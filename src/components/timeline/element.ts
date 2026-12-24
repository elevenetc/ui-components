import uiCss from '../../shared/ui.css?inline';
import css from './style.css?inline';
import { createShadowRoot, defineElement, upgradeProperties } from '../../shared/element.ts';
import { createApplyData, INVALID_DATA_HTML, type ApplyData } from '../../shared/invalidData.ts';
import { measureWithin } from '../../shared/measure.ts';
import { createScrollSync } from '../../shared/scrollSync.ts';
import { horizontalWheelDelta } from '../../shared/wheel.ts';
import { HIDDEN, joinAttribute, resolveCollisions, timesFit } from './collisions.ts';
import { formatDuration, type TimeFormatter } from './format.ts';
import { isHighlight, type TimelineHighlight } from './heatmap.ts';
import { composeTimeline, isOpen, latestTime, nodeEnds, type TimelineNode, type TimelineTrack } from './model.ts';
import { assertValidNodeRef, nodeInTracks, toggleNode, type NodeRef } from './nodeSelection.ts';
import { OPEN_END, renderDetailsHtml, renderSummaryHtml, renderTicksHtml, renderTimelineHtml } from './render.ts';
import { matchNodes, normalizeQuery } from './search.ts';
import { isSort, trackOrder, type TimelineSort } from './sort.ts';
import { revealScroll, summarizeTimeline } from './summary.ts';
import {
  hoverSelection,
  isDrag,
  isPending,
  NO_SELECTION,
  offsetAtPointer,
  pinSelection,
  releaseSelection,
  replayTime,
  type TimeSelection,
} from './selection.ts';
import { listenPinchZoom } from '../../shared/pinchZoom.ts';
import { anchoredScroll, clampZoom } from '../../shared/zoom.ts';
import { coversVisible, overflowingTicks, ticksIn, tickStep, type TickWindow } from '../../shared/ticks.ts';
import { maxZoomFor, ZOOM_STEP } from '../../shared/axisZoom.ts';

export const TIMELINE_TAG_NAME = 'timeline-view';

export interface TimeSelectEventDetail {
  /** Absolute pinned time, or `null` when the cursor was released. */
  time: number | null;
}

export interface NodeSelectEventDetail {
  /** Selected node position in `tracks`, or `null` when it was unselected. */
  node: NodeRef | null;
}

export interface SearchEventDetail {
  query: string;
  /** Nodes whose name contains the query; empty when the query is blank. */
  matches: readonly NodeRef[];
}

export interface HighlightEventDetail {
  highlight: TimelineHighlight;
}

export interface SortEventDetail {
  sort: TimelineSort;
}

// Distance between ruler marks; room for a label such as 12:34:56 plus breathing space
const MIN_TICK_SPACING_PX = 80;

// Static shell: rendered once, so controls keep focus and scroll position survives data updates
const SHELL_HTML =
  `<div data-layout>` +
  `<div data-root>` +
  `<div data-header>` +
  `<div data-title><slot name="title"></slot></div>` +
  `<input type="search" data-search data-ui-field placeholder="Search" aria-label="Search nodes" autocomplete="off" spellcheck="false">` +
  `<span data-highlight-field data-ui-select>` +
  `<select data-highlight data-ui-field aria-label="Highlight" title="Highlight">` +
  `<option value="default">Default</option>` +
  `<option value="heatmap">Time heat-map</option>` +
  `</select>` +
  `</span>` +
  // Hidden with a single track: there is nothing to reorder
  `<span data-sort-field data-ui-select>` +
  `<select data-sort data-ui-field aria-label="Sort tracks" title="Sort tracks">` +
  `<option value="time">Sort by time</option>` +
  `<option value="duration">Sort by total duration</option>` +
  `</select>` +
  `</span>` +
  `<div data-controls data-ui-group role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" data-ui-button aria-label="Zoom out">\u2212</button>` +
  `<button type="button" data-zoom="in" data-ui-button aria-label="Zoom in">+</button>` +
  `<button type="button" data-zoom="fit" data-ui-button="text" aria-label="Fit to view">Fit</button>` +
  `</div>` +
  `</div>` +
  `<div data-scroll>` +
  `<div data-bars></div>` +
  `<div data-ruler-viewport><div data-ruler-content></div></div>` +
  `<div data-cursor-layer aria-hidden="true"><div data-cursor-content><div data-cursor></div></div></div>` +
  `</div>` +
  INVALID_DATA_HTML +
  `</div>` +
  // Hidden unless the host has the `details` attribute
  `<aside data-details aria-label="Node details">` +
  `<div data-details-scroll>` +
  `<div data-details-empty><slot name="details-empty"><div data-summary></div></slot></div>` +
  `<div data-details-content aria-live="polite"></div>` +
  `</div>` +
  // Outside the scroller, so it stays in the corner while long metadata scrolls
  `<button type="button" data-details-close aria-label="Close details" title="Close">\u00d7</button>` +
  `</aside>` +
  `</div>`;

export class TimelineElement extends HTMLElement {
  #tracks: readonly TimelineTrack[] = [{ nodes: [] }];
  #formatTime: TimeFormatter = formatDuration;
  #timeUnit = 1;
  #zoom = 1;
  #origin = 0;
  #span = 1;
  /** Latest start or end, absolute: open nodes without a later neighbour have run at least until then. */
  #latest = 0;
  /** `nodeEnds` of every track, `[track][input index]`. */
  #ends: readonly (readonly (number | null)[])[] = [];
  /** No nodes at all: the ruler stays blank instead of showing the fallback span. */
  #empty = true;
  #selection: TimeSelection = NO_SELECTION;
  #selectedNode: NodeRef | null = null;
  #searchQuery = '';
  #searchMatches: readonly NodeRef[] = [];
  #highlight: TimelineHighlight = 'default';
  #sort: TimelineSort = 'time';
  /** Offsets covered by the rendered ticks; `null` forces a re-render. */
  #tickWindow: TickWindow | null = null;
  /** Last pointer x over the ruler (viewport px), `null` while the pointer is outside it. */
  #pointerX: number | null = null;
  /**
   * Active press that moves the pinned cursor. `x` is the last pointer x, `moved` turns true once it passes the drag
   * threshold (a press on the ruler pins at once, so it starts moved).
   */
  #drag: { pointerId: number; startX: number; x: number; moved: boolean } | null = null;
  #suppressCursorClick = false;
  /** Start offset of every rendered node, `[track][lane child]`, so pending nodes are found without reading the DOM. */
  #starts: readonly (readonly number[])[] = [];
  /** Replay time the pending marks were painted for; `undefined` forces a repaint. */
  #paintedReplay: number | null | undefined = undefined;
  readonly #root: ShadowRoot;
  readonly #scroll: HTMLElement;
  /** One fixed rounded frame per track, each with an inset scroller whose rounded corners clip cut-off nodes. */
  readonly #bars: HTMLElement;
  /** Shared by all tracks; the primary scroller. */
  readonly #rulerViewport: HTMLElement;
  readonly #rulerContent: HTMLElement;
  /** Spans all bars and the ruler; moved by the shared scroll offset, so the cursor scrolls with the content. */
  readonly #cursorLayer: HTMLElement;
  readonly #scrollSync = createScrollSync();
  readonly #zoomOutButton: HTMLButtonElement;
  readonly #zoomInButton: HTMLButtonElement;
  readonly #fitButton: HTMLButtonElement;
  readonly #searchInput: HTMLInputElement;
  readonly #highlightSelect: HTMLSelectElement;
  readonly #sortField: HTMLElement;
  readonly #sortSelect: HTMLSelectElement;
  readonly #details: HTMLElement;
  readonly #detailsContent: HTMLElement;
  readonly #summary: HTMLElement;
  readonly #applyData: ApplyData;
  // Collisions, ticks and the zoom limit depend on rendered pixel width, so all are refreshed whenever the size changes.
  // Observes the ruler viewport, not the host: toggling the details panel changes the track width at a fixed host size.
  readonly #resizeObserver = new ResizeObserver(() => {
    this.#applyZoom(this.#zoom);
  });
  #collisionsFrame = 0;

  constructor() {
    super();
    this.#root = createShadowRoot(this, uiCss + css, SHELL_HTML);
    this.#scroll = this.#root.querySelector('[data-scroll]')!;
    this.#bars = this.#root.querySelector('[data-bars]')!;
    this.#rulerViewport = this.#root.querySelector('[data-ruler-viewport]')!;
    this.#rulerContent = this.#root.querySelector('[data-ruler-content]')!;
    this.#cursorLayer = this.#root.querySelector('[data-cursor-layer]')!;
    this.#zoomOutButton = this.#root.querySelector('[data-zoom="out"]')!;
    this.#zoomInButton = this.#root.querySelector('[data-zoom="in"]')!;
    this.#zoomOutButton.addEventListener('click', () => this.zoomOut());
    this.#zoomInButton.addEventListener('click', () => this.zoomIn());
    this.#fitButton = this.#root.querySelector('[data-zoom="fit"]')!;
    this.#fitButton.addEventListener('click', () => this.fit());
    this.#searchInput = this.#root.querySelector('[data-search]')!;
    this.#searchInput.addEventListener('input', () => this.#onSearchInput());
    this.#highlightSelect = this.#root.querySelector('[data-highlight]')!;
    this.#highlightSelect.addEventListener('change', () => this.#onHighlightChange());
    this.#sortField = this.#root.querySelector('[data-sort-field]')!;
    this.#sortSelect = this.#root.querySelector('[data-sort]')!;
    this.#sortSelect.addEventListener('change', () => this.#onSortChange());
    this.#details = this.#root.querySelector('[data-details]')!;
    this.#detailsContent = this.#root.querySelector('[data-details-content]')!;
    this.#summary = this.#root.querySelector('[data-summary]')!;
    this.#applyData = createApplyData(
      this,
      this.#root.querySelector('[data-layout]')!,
      [...this.#root.querySelectorAll<HTMLElement>('[data-header] > :not([data-title])')],
    );
    this.#root.querySelector('[data-details-close]')!.addEventListener('click', () => this.#selectNode(null));
    this.#summary.addEventListener('click', (event) => this.#onSummaryClick(event.target));
    // Not passive: horizontal gestures are taken over (preventDefault) so they scroll from anywhere in the component
    // Ctrl/cmd + wheel and trackpad pinch zoom continuously, keeping the time under the pointer in place
    listenPinchZoom(this.#root.querySelector('[data-root]')!, (factor, clientX) => {
      this.#applyZoom(this.#zoom * factor, clientX - this.#rulerViewport.getBoundingClientRect().left);
    });
    this.#root.querySelector('[data-root]')!.addEventListener('wheel', (event) => this.#onWheel(event as WheelEvent), {
      passive: false,
    });
    // Only the ruler drives the cursor: the bars stay free for node interactions
    this.#rulerContent.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    this.#rulerContent.addEventListener('pointerleave', () => this.#onPointerLeave());
    this.#rulerContent.addEventListener('pointerdown', (event) => this.#onRulerPointerDown(event));
    // Only a pinned cursor takes pointer events (see style.css), and it sits above the ruler, so a press on it never
    // reaches the ruler
    const cursor = this.#root.querySelector<HTMLElement>('[data-cursor]')!;
    cursor.addEventListener('pointerdown', (event) => this.#onCursorPointerDown(event));
    cursor.addEventListener('pointermove', (event) => this.#onDragMove(event));
    cursor.addEventListener('click', (event) => this.#onCursorClick(event.clientX, event.clientY));
    for (const target of [this.#rulerContent, cursor]) {
      target.addEventListener('pointerup', (event) => this.#endDrag(event));
      target.addEventListener('pointercancel', (event) => this.#endDrag(event));
    }
    this.#bars.addEventListener('click', (event) => this.#onBarsClick(event.target));
    // The ruler viewport always ends at the shared scroll position, whichever scroller started the scroll
    this.#rulerViewport.addEventListener('scroll', () => this.#onScroll(), { passive: true });
    this.#render(this.#tracks, this.#formatTime);
    this.#updateZoomButtons();
    this.#paintDetails();
  }

  connectedCallback(): void {
    upgradeProperties<TimelineElement>(this, ['tracks', 'nodes', 'formatTime', 'timeUnit', 'zoom', 'selectedTime', 'selectedNode', 'searchQuery', 'highlight', 'sort', 'details', 'hideSearch', 'hideHighlight', 'hideSort']);
    this.#resizeObserver.observe(this.#rulerViewport);
  }

  disconnectedCallback(): void {
    this.#resizeObserver.disconnect();
    cancelAnimationFrame(this.#collisionsFrame);
    this.#collisionsFrame = 0;
  }

  /** Stacked bars sharing time, ruler, zoom and scroll. */
  get tracks(): readonly TimelineTrack[] {
    return this.#tracks;
  }

  set tracks(tracks: readonly TimelineTrack[]) {
    // Render first: invalid input throws before any state changes
    this.#applyData('tracks', () => {
      this.#render(tracks, this.#formatTime);
      this.#tracks = tracks;
      this.#selectedNode = nodeInTracks(this.#selectedNode, tracks);
      this.#paintSelectedNode();
      this.#paintDetails();
      this.#updateSearch();
    });
  }

  /** Shorthand for a single track. Reads the first track's nodes. */
  get nodes(): readonly TimelineNode[] {
    return this.#tracks[0]?.nodes ?? [];
  }

  set nodes(nodes: readonly TimelineNode[]) {
    this.tracks = [{ nodes }];
  }

  /** Formats node start/end times and ruler ticks. */
  get formatTime(): TimeFormatter {
    return this.#formatTime;
  }

  set formatTime(formatTime: TimeFormatter) {
    this.#render(this.#tracks, formatTime);
    this.#formatTime = formatTime;
    this.#paintSearch();
    this.#paintDetails();
  }

  /** Seconds per value unit (1 for seconds, 0.001 for milliseconds), so ruler steps land on round durations. */
  get timeUnit(): number {
    return this.#timeUnit;
  }

  set timeUnit(timeUnit: number) {
    if (!Number.isFinite(timeUnit) || timeUnit <= 0) {
      throw new RangeError(`timeUnit must be a positive finite number, got ${timeUnit}`);
    }
    this.#timeUnit = timeUnit;
    // Track totals in the subtitles are formatted with it
    this.#render(this.#tracks, this.#formatTime);
    this.#paintSearch();
    this.#paintDetails();
  }

  /** Content width multiplier: 1 fits the whole timeline, each step doubles it. */
  get zoom(): number {
    return this.#zoom;
  }

  set zoom(zoom: number) {
    this.#applyZoom(zoom);
  }

  /** Absolute pinned time, or `null` when the cursor follows the pointer. Setting a number pins the cursor there. */
  get selectedTime(): number | null {
    return this.#selection.pinned ? this.#selection.at : null;
  }

  set selectedTime(time: number | null) {
    if (time !== null && !Number.isFinite(time)) {
      throw new RangeError(`selectedTime must be a finite number or null, got ${time}`);
    }
    this.#setSelection(time === null ? NO_SELECTION : { pinned: true, at: time });
  }

  /** Selected node position in `tracks`, or `null`. Kept across data updates while the position exists. */
  get selectedNode(): NodeRef | null {
    return this.#selectedNode;
  }

  set selectedNode(node: NodeRef | null) {
    assertValidNodeRef(node, this.#tracks);
    this.#selectedNode = node === null ? null : { track: node.track, index: node.index };
    this.#paintSelectedNode();
    this.#paintDetails();
  }

  /** Shows a panel on the right with the selected node's name, times and `metadata`. Reflects the `details` attribute. */
  get details(): boolean {
    return this.hasAttribute('details');
  }

  set details(enabled: boolean) {
    this.toggleAttribute('details', enabled);
  }

  /** Hides the search field, e.g. when another component drives `searchQuery`. Reflects the `hide-search` attribute. */
  get hideSearch(): boolean {
    return this.hasAttribute('hide-search');
  }

  set hideSearch(hidden: boolean) {
    this.toggleAttribute('hide-search', hidden);
  }

  /** Hides the highlight dropdown, e.g. when another component owns it. Reflects the `hide-highlight` attribute. */
  get hideHighlight(): boolean {
    return this.hasAttribute('hide-highlight');
  }

  set hideHighlight(hidden: boolean) {
    this.toggleAttribute('hide-highlight', hidden);
  }

  /** Text in the search field. Nodes whose name contains it (case-insensitive) are marked; the rest are dimmed. */
  get searchQuery(): string {
    return this.#searchQuery;
  }

  set searchQuery(query: string) {
    if (typeof query !== 'string') throw new TypeError(`searchQuery must be a string, got ${typeof query}`);
    this.#searchQuery = query;
    if (this.#searchInput.value !== query) this.#searchInput.value = query;
    this.#updateSearch();
  }

  /** Nodes matching `searchQuery`, in track then input order. Empty when the query is blank. */
  get searchMatches(): readonly NodeRef[] {
    return this.#searchMatches;
  }

  /** How nodes are coloured: `'default'` (track `color` or the theme colour) or `'heatmap'` (shortest green, longest red). */
  get highlight(): TimelineHighlight {
    return this.#highlight;
  }

  set highlight(highlight: TimelineHighlight) {
    if (!isHighlight(highlight)) throw new RangeError(`highlight must be 'default' or 'heatmap', got ${String(highlight)}`);
    this.#highlight = highlight;
    this.#highlightSelect.value = highlight;
    this.#bars.setAttribute('data-highlight-mode', highlight);
  }

  /** Track order: `'time'` (input order) or `'duration'` (shortest total node duration on top, longest at the bottom). */
  get sort(): TimelineSort {
    return this.#sort;
  }

  set sort(sort: TimelineSort) {
    if (!isSort(sort)) throw new RangeError(`sort must be 'time' or 'duration', got ${String(sort)}`);
    this.#sortSelect.value = sort;
    if (sort === this.#sort) return;
    this.#sort = sort;
    this.#render(this.#tracks, this.#formatTime);
    this.#paintSearch();
  }

  /** Hides the sort dropdown, e.g. when another component owns it. Reflects the `hide-sort` attribute. */
  get hideSort(): boolean {
    return this.hasAttribute('hide-sort');
  }

  set hideSort(hidden: boolean) {
    this.toggleAttribute('hide-sort', hidden);
  }

  zoomIn(): void {
    this.#applyZoom(this.#zoom * ZOOM_STEP);
  }

  zoomOut(): void {
    this.#applyZoom(this.#zoom / ZOOM_STEP);
  }

  /** Resets the zoom so the whole timeline fits the viewport. */
  fit(): void {
    this.#applyZoom(1);
  }

  #render(tracks: readonly TimelineTrack[], formatTime: TimeFormatter): void {
    const layout = composeTimeline(tracks);
    const { bars, ruler } = renderTimelineHtml(layout, formatTime, {
      order: trackOrder(tracks, this.#sort),
      // A duration, not a point in time: a custom formatTime may print clock times
      formatTotal: (duration) => formatDuration(duration * this.#timeUnit),
    });
    this.#sortField.hidden = tracks.length < 2;
    // The ruler viewport survives re-renders, so it carries the scroll position over to the new bars
    const scrollLeft = this.#rulerViewport.scrollLeft;
    this.#bars.innerHTML = bars;
    this.#rulerContent.innerHTML = ruler;
    this.#scrollSync.setElements([
      this.#rulerViewport,
      ...this.#bars.querySelectorAll<HTMLElement>('[data-bar-viewport]'),
    ]);
    if (scrollLeft > 0) this.#scrollSync.scrollTo(scrollLeft);
    this.#origin = layout.origin;
    this.#span = layout.span;
    this.#latest = latestTime(tracks);
    this.#ends = tracks.map(({ nodes }) => nodeEnds(nodes));
    this.#empty = layout.tracks.every((track) => track.items.length === 0);
    this.#tickWindow = null;
    this.#cursorLayer.style.setProperty('--span', String(layout.span));
    this.#starts = layout.tracks.map((track) => track.items.map((item) => item.start));
    this.#paintedReplay = undefined;
    this.#paintSelection();
    this.#paintSelectedNode();
    this.#scheduleCollisions();
  }

  #timeAtPointer(clientX: number): number {
    const rect = this.#rulerContent.getBoundingClientRect();
    return this.#origin + offsetAtPointer(clientX, rect.left, rect.width, this.#span);
  }

  #onPointerMove(event: PointerEvent): void {
    if (this.#onDragMove(event)) return;
    this.#hoverAt(event.clientX);
  }

  #hoverAt(clientX: number): void {
    this.#pointerX = clientX;
    this.#setSelection(hoverSelection(this.#selection, this.#timeAtPointer(clientX)));
  }

  #onPointerLeave(): void {
    this.#pointerX = null;
    this.#setSelection(hoverSelection(this.#selection, null));
  }

  #onRulerPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.#startDrag(event, event.currentTarget as HTMLElement, true);
    this.#pinAt(event.clientX);
  }

  #onCursorPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    // Not moved yet: without travel it stays a click, which releases the cursor
    this.#suppressCursorClick = false;
    this.#startDrag(event, event.currentTarget as HTMLElement, false);
  }

  #startDrag(event: PointerEvent, target: HTMLElement, moved: boolean): void {
    // Captured, so the drag keeps going when the pointer leaves the ruler or the thin cursor line
    target.setPointerCapture(event.pointerId);
    // No text selection or native drag while scrubbing
    event.preventDefault();
    this.#drag = { pointerId: event.pointerId, startX: event.clientX, x: event.clientX, moved };
  }

  /** Moves the pin while a drag is active; returns whether the event belonged to one. */
  #onDragMove(event: PointerEvent): boolean {
    const drag = this.#drag;
    if (drag === null || drag.pointerId !== event.pointerId) return false;
    drag.x = event.clientX;
    drag.moved ||= isDrag(drag.startX, event.clientX);
    if (drag.moved) this.#pinAt(event.clientX);
    return true;
  }

  #endDrag(event: PointerEvent): void {
    if (this.#drag?.pointerId !== event.pointerId) return;
    // Kept until the click that follows pointerup, so a drag of the pinned cursor doesn't release it. A ruler drag's
    // click lands on the ruler (the capture target), not on the cursor.
    this.#suppressCursorClick = this.#drag.moved && event.currentTarget !== this.#rulerContent;
    this.#drag = null;
  }

  #pinAt(clientX: number): void {
    const at = this.#timeAtPointer(clientX);
    if (this.#selection.pinned && this.#selection.at === at) return;
    this.#setSelection(pinSelection(at));
    this.#dispatchTimeSelect();
  }

  #onCursorClick(clientX: number, clientY: number): void {
    if (this.#suppressCursorClick) {
      this.#suppressCursorClick = false;
      return;
    }
    // The pinned line also crosses the bars: released there, it has no ruler pointer to follow, so it hides
    const ruler = this.#rulerContent.getBoundingClientRect();
    const overRuler = clientY >= ruler.top && clientY < ruler.bottom;
    this.#setSelection(releaseSelection(overRuler ? this.#timeAtPointer(clientX) : null));
    this.#dispatchTimeSelect();
  }

  #onBarsClick(target: EventTarget | null): void {
    const node = target instanceof Element ? target.closest<HTMLElement>('[data-timeline-node]') : null;
    const lane = node?.closest<HTMLElement>('[data-lane]');
    if (!node || !lane) return;
    const clicked = { track: Number(lane.dataset.track), index: Number(node.dataset.index) };
    this.#selectNode(toggleNode(this.#selectedNode, clicked));
  }

  #onSummaryClick(target: EventTarget | null): void {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-show]') : null;
    if (!button) return;
    const { longest, shortest } = summarizeTimeline(this.#tracks);
    const ref = button.dataset.show === 'longest' ? longest : shortest;
    if (ref === null) return;
    this.#selectNode(ref);
    this.#revealNode(ref);
  }

  #selectNode(ref: NodeRef | null): void {
    this.#selectedNode = ref;
    this.#paintSelectedNode();
    this.#paintDetails();
    this.dispatchEvent(
      new CustomEvent<NodeSelectEventDetail>('nodeselect', {
        detail: { node: this.#selectedNode },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Scrolls the shared viewport so the node is visible; does nothing when it already is. */
  #revealNode({ track, index }: NodeRef): void {
    const node = this.#bars.querySelector<HTMLElement>(`[data-track="${track}"] > [data-index="${index}"]`);
    const viewport = node?.closest<HTMLElement>('[data-bar-viewport]');
    if (!node || !viewport) return;
    const { left, right } = measureWithin(viewport)(node);
    const { scrollLeft, clientWidth } = viewport;
    const target = revealScroll(left + scrollLeft, right + scrollLeft, { scrollLeft, width: clientWidth });
    if (target !== scrollLeft) this.#scrollSync.scrollTo(target);
  }

  // Targeted lookups instead of a pass over every node: large timelines hold thousands of nodes
  #paintSelectedNode(): void {
    this.#bars.querySelector('[data-selected]')?.removeAttribute('data-selected');
    const selected = this.#selectedNode;
    if (selected === null) return;
    this.#bars
      .querySelector(`[data-track="${selected.track}"] > [data-index="${selected.index}"]`)
      ?.setAttribute('data-selected', '');
  }

  // Painted while the panel is hidden too: one node is cheap, and toggling `details` needs no extra hook
  #paintDetails(): void {
    const ref = this.#selectedNode;
    const node = ref === null ? undefined : this.#tracks[ref.track]?.nodes[ref.index];
    this.#details.toggleAttribute('data-has-node', node !== undefined);
    if (ref === null || node === undefined) {
      this.#detailsContent.replaceChildren();
      this.#paintSummary();
      return;
    }
    const format = (value: number): string => this.#formatTime(value - this.#origin, value);
    this.#detailsContent.innerHTML = renderDetailsHtml({
      name: node.name,
      from: format(node.start),
      to: node.end === undefined || node.end === null ? OPEN_END : format(node.end),
      duration: this.#nodeDuration(node, ref),
      metadata: node.metadata,
    });
  }

  // Durations, not points in time: a custom formatTime may print clock times, so the default formatter is used.
  // The real end of an open node is unknown: it counts up to the next node of its track or the latest time, as a minimum.
  #nodeDuration(node: TimelineNode, { track, index }: NodeRef): string {
    const end = this.#ends[track]?.[index] ?? this.#latest;
    const duration = formatDuration((end - node.start) * this.#timeUnit);
    return isOpen(node) ? `\u2265 ${duration}` : duration;
  }

  // Durations, not points in time: a custom formatTime may print clock times, so the default formatter is used
  #paintSummary(): void {
    const { total, count, longest, shortest } = summarizeTimeline(this.#tracks);
    const duration = (value: number): string => formatDuration(value * this.#timeUnit);
    const summaryNode = (ref: NodeRef | null) => {
      const node = ref === null ? undefined : this.#tracks[ref.track]?.nodes[ref.index];
      return ref === null || node === undefined ? null : { name: node.name, duration: this.#nodeDuration(node, ref) };
    };
    this.#summary.innerHTML = renderSummaryHtml({
      total: duration(total),
      count,
      longest: summaryNode(longest),
      shortest: summaryNode(shortest),
    });
  }

  #onSearchInput(): void {
    this.searchQuery = this.#searchInput.value;
    this.dispatchEvent(
      new CustomEvent<SearchEventDetail>('searchchange', {
        detail: { query: this.#searchQuery, matches: this.#searchMatches },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onHighlightChange(): void {
    this.highlight = this.#highlightSelect.value as TimelineHighlight;
    this.dispatchEvent(
      new CustomEvent<HighlightEventDetail>('highlightchange', {
        detail: { highlight: this.#highlight },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onSortChange(): void {
    this.sort = this.#sortSelect.value as TimelineSort;
    this.dispatchEvent(
      new CustomEvent<SortEventDetail>('sortchange', {
        detail: { sort: this.#sort },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #updateSearch(): void {
    this.#searchMatches = matchNodes(this.#tracks, this.#searchQuery);
    this.#paintSearch();
  }

  // One pass over the lanes instead of a lookup per match: a short query can match thousands of nodes
  #paintSearch(): void {
    const active = normalizeQuery(this.#searchQuery) !== '';
    this.#bars.toggleAttribute('data-searching', active);
    const matched = new Set(this.#searchMatches.map(({ track, index }) => `${track}:${index}`));
    this.#bars.querySelectorAll<HTMLElement>('[data-lane]').forEach((lane) => {
      for (const node of lane.children) {
        node.toggleAttribute('data-match', matched.has(`${lane.dataset.track}:${(node as HTMLElement).dataset.index}`));
      }
    });
  }

  // Skipped while only the hover cursor moves: it doesn't replay, so the marks stay as they are
  #paintPending(): void {
    const replay = replayTime(this.#selection);
    if (replay === this.#paintedReplay) return;
    this.#paintedReplay = replay;
    const at = replay === null ? null : replay - this.#origin;
    // Lanes are in display order, which differs from the input order when sorted
    this.#bars.querySelectorAll<HTMLElement>('[data-lane]').forEach((lane) => {
      const starts = this.#starts[Number(lane.dataset.track)] ?? [];
      Array.from(lane.children).forEach((node, index) => {
        node.toggleAttribute('data-pending', isPending(starts[index] ?? 0, at));
      });
    });
  }

  #dispatchTimeSelect(): void {
    this.dispatchEvent(
      new CustomEvent<TimeSelectEventDetail>('timeselect', {
        detail: { time: this.selectedTime },
        bubbles: true,
        composed: true,
      }),
    );
  }

  #onScroll(): void {
    this.#cursorLayer.style.setProperty('--scroll-left', String(this.#rulerViewport.scrollLeft));
    this.#updateTicks();
    // Wheel over the ruler moves the content under a still pointer: keep the cursor under the pointer
    if (this.#drag?.moved) this.#pinAt(this.#drag.x);
    else if (this.#pointerX !== null) this.#hoverAt(this.#pointerX);
  }

  #setSelection(selection: TimeSelection): void {
    this.#selection = selection;
    this.#paintSelection();
  }

  #paintSelection(): void {
    this.#paintPending();
    const { pinned, at } = this.#selection;
    if (at === null) {
      this.#cursorLayer.removeAttribute('data-state');
      return;
    }
    this.#cursorLayer.setAttribute('data-state', pinned ? 'pinned' : 'hover');
    // Offset from the origin: CSS never sees large absolute values (e.g. epoch ms)
    this.#cursorLayer.style.setProperty('--at', String(at - this.#origin));
  }

  /**
   * Native wheel scrolling only works over a scroller, not over the gaps between bars, frame padding or controls.
   * Horizontal gestures anywhere in the component drive the shared scroll instead; the sync mirrors it to every row.
   */
  #onWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return; // zoom (see listenPinchZoom)
    const viewport = this.#rulerViewport;
    if (viewport.scrollWidth <= viewport.clientWidth) return; // nothing to scroll: keep browser gestures
    const delta = horizontalWheelDelta(event, viewport.clientWidth);
    if (delta === 0) return; // vertical: let the page scroll
    // Also stops native scrolling of the scroller under the pointer (no double scroll) and swipe-back navigation
    event.preventDefault();
    viewport.scrollLeft += delta;
  }

  #maxZoom(): number {
    // Not laid out yet: keep the requested zoom, it is clamped on the first resize
    const width = this.#rulerViewport.clientWidth;
    return width > 0 ? maxZoomFor(width) : Number.POSITIVE_INFINITY;
  }

  /** @param anchorPx viewport x that keeps its time in place (the pointer); the centre by default */
  #applyZoom(requested: number, anchorPx?: number): void {
    const zoom = clampZoom(requested, 1, this.#maxZoom());
    if (zoom !== this.#zoom) {
      const viewport = this.#rulerViewport;
      const before = { offset: viewport.scrollLeft, viewport: viewport.clientWidth, content: viewport.scrollWidth };
      this.#zoom = zoom;
      this.#scroll.style.setProperty('--zoom', String(zoom));
      if (before.content > 0) {
        this.#scrollSync.scrollTo(anchoredScroll(before, viewport.scrollWidth, anchorPx));
      }
    }
    this.#updateZoomButtons();
    // Synchronous: layout is already fresh, and a frame with stale joins/extensions would flicker
    this.#resolveCollisions();
  }

  #updateZoomButtons(): void {
    this.#zoomOutButton.disabled = this.#zoom <= 1;
    this.#fitButton.disabled = this.#zoom <= 1;
    this.#zoomInButton.disabled = this.#zoom >= this.#maxZoom();
  }

  // Batched into one frame: several renders in a row cost a single layout read
  #scheduleCollisions(): void {
    if (this.#collisionsFrame !== 0 || !this.isConnected) return;
    this.#collisionsFrame = requestAnimationFrame(() => {
      this.#collisionsFrame = 0;
      this.#resolveCollisions();
    });
  }

  #resolveCollisions(): void {
    const ruler = this.#rulerContent.querySelector<HTMLElement>('[data-ruler]');
    if (ruler === null || ruler.clientWidth === 0) return;

    const lanes = [...this.#bars.querySelectorAll<HTMLElement>('[data-lane]')];
    const laneNodes = lanes.map((lane) => [...lane.querySelectorAll<HTMLElement>('[data-timeline-node]')]);
    // Measure the natural geometry: extensions from the previous pass would read as already-flush neighbours
    laneNodes.flat().forEach((node) => node.style.removeProperty('--join-extend'));

    // The ruler's negative inline margin is half the gap (same as the lanes), already resolved to px
    const gapPx = -2 * parseFloat(getComputedStyle(ruler).marginLeft);

    // All reads before any write, so the pass costs a single layout
    const collisions = lanes.map((lane, laneIndex) => resolveCollisions(laneNodes[laneIndex]!.map(measureWithin(lane)), gapPx));
    const timesShown = laneNodes.map((nodes) => nodes.map(nodeTimesFit));

    // Each track resolves its own collisions
    laneNodes.forEach((nodes, laneIndex) => {
      const { flags, extend } = collisions[laneIndex]!;
      nodes.forEach((node, index) => {
        const nodeFlags = flags[index]!;
        node.toggleAttribute('data-hidden', (nodeFlags & HIDDEN) !== 0);
        node.toggleAttribute('data-times-hidden', !timesShown[laneIndex]![index]);
        const join = joinAttribute(nodeFlags);
        if (join === null) node.removeAttribute('data-join');
        else node.setAttribute('data-join', join);
        if (extend[index]! > 0) node.style.setProperty('--join-extend', `${extend[index]}px`);
      });
    });

    this.#tickWindow = null;
    this.#updateTicks();
  }

  /**
   * The ruler shows regular ticks at a round step chosen for the current pixel width. Only the visible range plus one
   * viewport on each side is rendered: at max zoom the whole ruler would hold ~100k ticks.
   */
  #updateTicks(): void {
    const ruler = this.#rulerContent.querySelector<HTMLElement>('[data-ruler]');
    const contentPx = this.#rulerContent.clientWidth;
    if (ruler === null || contentPx === 0 || this.#empty) return;

    const step = tickStep(this.#span, contentPx, MIN_TICK_SPACING_PX, this.#timeUnit);
    const toOffset = (px: number): number => (px / contentPx) * this.#span;
    const { scrollLeft, clientWidth } = this.#rulerViewport;
    if (coversVisible(this.#tickWindow, step, toOffset(scrollLeft), toOffset(scrollLeft + clientWidth))) return;

    const window = { step, from: toOffset(scrollLeft - clientWidth), to: toOffset(scrollLeft + 2 * clientWidth) };
    this.#tickWindow = window;
    ruler.innerHTML = renderTicksHtml(ticksIn(this.#span, window), this.#origin, this.#formatTime);

    // Hidden with visibility: the label near the end that would be cut off by the ruler edge
    const ticks = [...ruler.querySelectorAll<HTMLElement>('[data-tick]')];
    const measure = measureWithin(this.#rulerContent);
    const hidden = overflowingTicks(ticks.map((tick) => measure(tick).right), contentPx);
    ticks.forEach((tick, index) => tick.toggleAttribute('data-hidden', hidden[index] === 1));
  }
}

function nodeTimesFit(node: HTMLElement): boolean {
  const times = node.querySelector<HTMLElement>('[data-times]');
  const start = times?.firstElementChild as HTMLElement | null | undefined;
  const end = times?.lastElementChild as HTMLElement | null | undefined;
  if (!times || !start || !end) return false;
  return timesFit(times.clientWidth, start.offsetWidth, end.offsetWidth);
}

export function defineTimelineElement(tagName: string = TIMELINE_TAG_NAME): void {
  defineElement(tagName, TimelineElement);
}

declare global {
  interface HTMLElementTagNameMap {
    [TIMELINE_TAG_NAME]: TimelineElement;
  }

  interface HTMLElementEventMap {
    timeselect: CustomEvent<TimeSelectEventDetail>;
    nodeselect: CustomEvent<NodeSelectEventDetail>;
    searchchange: CustomEvent<SearchEventDetail>;
    highlightchange: CustomEvent<HighlightEventDetail>;
    sortchange: CustomEvent<SortEventDetail>;
  }
}
