import uiCss from '../../shared/ui.css?inline';
import css from './style.css?inline';
import { createShadowRoot, defineElement, upgradeProperties } from '../../shared/element.ts';
import { createApplyData, INVALID_DATA_HTML, type ApplyData } from '../../shared/invalidData.ts';
import { isHighlight, type Highlight } from '../../shared/highlight.ts';
import { normalizeQuery } from '../../shared/search.ts';
import { anchoredScroll, clampZoom } from '../../shared/zoom.ts';
import { applyGraphData, layoutGraph, type GraphData, type GraphLayout, type GraphSpec } from './model.ts';
import { renderGraphHtml } from './render.ts';
import { matchGraph, NO_MATCHES, type GraphSearchMatches } from './search.ts';
import { hasNode, isClick, nodeInLayout, toggleNode } from './selection.ts';
import { morphInnerHtml } from './morph.ts';
import { listenPinchZoom } from '../../shared/pinchZoom.ts';
import { fitZoom, MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from './zoom.ts';

export const GRAPH_TAG_NAME = 'graph-view';

// Static shell: rendered once, so controls keep focus and scroll position survives data updates
const SHELL_HTML =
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
  `<div data-controls data-ui-group role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" data-ui-button aria-label="Zoom out">−</button>` +
  `<button type="button" data-zoom="in" data-ui-button aria-label="Zoom in">+</button>` +
  `<button type="button" data-zoom="fit" data-ui-button="text" aria-label="Fit to view">Fit</button>` +
  `</div>` +
  `</div>` +
  `<div data-viewport><div data-content></div></div>` +
  INVALID_DATA_HTML +
  `</div>`;

/** Detail of `searchchange`. Not in `HTMLElementEventMap`: the timeline already types that name with its own detail. */
export interface GraphSearchEventDetail {
  query: string;
  matches: GraphSearchMatches;
}

/** Detail of `nodeselect`. Not in `HTMLElementEventMap`, for the same reason. */
export interface GraphNodeSelectEventDetail {
  node: string | null;
}

/** Detail of `highlightchange`. Not in `HTMLElementEventMap`, for the same reason. */
export interface GraphHighlightEventDetail {
  highlight: Highlight;
}

const EMPTY_SPEC: GraphSpec = { groups: [] };

export class GraphElement extends HTMLElement {
  #spec: GraphSpec = EMPTY_SPEC;
  #data: GraphData = {};
  #layout: GraphLayout = layoutGraph(EMPTY_SPEC);
  #zoom = 1;
  #searchQuery = '';
  #searchMatches: GraphSearchMatches = NO_MATCHES;
  #selectedNode: string | null = null;
  #highlight: Highlight = 'default';
  /** Where a press on a node started: it selects on release unless the pointer moved (a pan). */
  #press: { pointerId: number; node: string; x: number; y: number } | null = null;
  /** fit() called before the element had a size: applied on the first resize. */
  #pendingFit = false;
  #pan: { pointerId: number; x: number; y: number } | null = null;
  readonly #root: ShadowRoot;
  readonly #viewport: HTMLElement;
  readonly #content: HTMLElement;
  readonly #zoomOutButton: HTMLButtonElement;
  readonly #zoomInButton: HTMLButtonElement;
  readonly #searchInput: HTMLInputElement;
  readonly #highlightSelect: HTMLSelectElement;
  readonly #applyData: ApplyData;
  readonly #resizeObserver = new ResizeObserver(() => {
    if (this.#pendingFit) this.fit();
  });

  constructor() {
    super();
    this.#root = createShadowRoot(this, uiCss + css, SHELL_HTML);
    this.#viewport = this.#root.querySelector('[data-viewport]')!;
    this.#content = this.#root.querySelector('[data-content]')!;
    this.#zoomOutButton = this.#root.querySelector('[data-zoom="out"]')!;
    this.#zoomInButton = this.#root.querySelector('[data-zoom="in"]')!;
    this.#zoomOutButton.addEventListener('click', () => this.zoomOut());
    this.#zoomInButton.addEventListener('click', () => this.zoomIn());
    this.#root.querySelector('[data-zoom="fit"]')!.addEventListener('click', () => this.fit());
    this.#searchInput = this.#root.querySelector('[data-search]')!;
    this.#searchInput.addEventListener('input', () => this.#onSearchInput());
    this.#highlightSelect = this.#root.querySelector('[data-highlight]')!;
    this.#applyData = createApplyData(
      this,
      this.#root.querySelector('[data-root]')!,
      [...this.#root.querySelectorAll<HTMLElement>('[data-header] > :not([data-title])')],
    );
    this.#highlightSelect.addEventListener('change', () => this.#onHighlightChange());
    this.#content.setAttribute('data-highlight-mode', this.#highlight);
    // Ctrl/cmd + wheel and trackpad pinch zoom at the pointer; a plain wheel scrolls natively
    listenPinchZoom(this.#viewport, (factor, clientX, clientY) => this.#onPinchZoom(factor, clientX, clientY));
    this.#viewport.addEventListener('pointerdown', (event) => this.#onPointerDown(event));
    this.#viewport.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    this.#viewport.addEventListener('pointerup', (event) => {
      this.#onPress(event);
      this.#endPan(event);
    });
    this.#viewport.addEventListener('pointercancel', (event) => {
      this.#press = null;
      this.#endPan(event);
    });
    this.#render(this.#layout, this.#data);
    this.#updateZoomButtons();
  }

  connectedCallback(): void {
    upgradeProperties<GraphElement>(this, ['spec', 'data', 'zoom', 'searchQuery', 'hideSearch', 'selectedNode', 'highlight', 'hideHighlight']);
    this.#resizeObserver.observe(this.#viewport);
  }

  disconnectedCallback(): void {
    this.#resizeObserver.disconnect();
  }

  /** Static template: groups on a grid, nodes, edges, metrics. */
  get spec(): GraphSpec {
    return this.#spec;
  }

  set spec(spec: GraphSpec) {
    // Lay out and render first: invalid input throws before any state changes
    this.#applyData('spec', () => {
      const layout = layoutGraph(spec);
      this.#render(layout, this.#data);
      this.#selectedNode = nodeInLayout(this.#selectedNode, layout);
      this.#spec = spec;
      this.#layout = layout;
      this.#paintSelection();
    });
  }

  /** Runtime overlay keyed by node and edge id: states, labels, badges. */
  get data(): GraphData {
    return this.#data;
  }

  set data(data: GraphData) {
    this.#applyData('data', () => {
      this.#render(this.#layout, data);
      this.#data = data;
    });
  }

  /** Scale of the diagram: 1 is the natural size from the metrics. */
  get zoom(): number {
    return this.#zoom;
  }

  set zoom(zoom: number) {
    this.#pendingFit = false;
    this.#applyZoom(zoom);
  }

  /** Text in the search field. Nodes whose label contains it (case-insensitive) get a ring; the rest are dimmed. */
  get searchQuery(): string {
    return this.#searchQuery;
  }

  set searchQuery(query: string) {
    if (typeof query !== 'string') throw new TypeError(`searchQuery must be a string, got ${typeof query}`);
    this.#searchQuery = query;
    if (this.#searchInput.value !== query) this.#searchInput.value = query;
    this.#paintSearch(this.#layout);
  }

  /** Node and edge ids matching `searchQuery`. Empty when the query is blank. */
  get searchMatches(): GraphSearchMatches {
    return this.#searchMatches;
  }

  /** Hides the search field, e.g. when another component drives `searchQuery`. Reflects the `hide-search` attribute. */
  get hideSearch(): boolean {
    return this.hasAttribute('hide-search');
  }

  set hideSearch(hidden: boolean) {
    this.toggleAttribute('hide-search', hidden);
  }

  /** Id of the selected node or `null`. A click on a node selects it; a click on the selected node unselects it. */
  get selectedNode(): string | null {
    return this.#selectedNode;
  }

  set selectedNode(id: string | null) {
    if (id !== null && (typeof id !== 'string' || !hasNode(this.#layout, id))) {
      throw new RangeError(`selectedNode: unknown node ${JSON.stringify(id)}`);
    }
    this.#selectedNode = id;
    this.#paintSelection();
  }

  /** How nodes are coloured: `'default'` (states and colours) or `'heatmap'` (by `data` duration, shortest green, longest red). */
  get highlight(): Highlight {
    return this.#highlight;
  }

  set highlight(highlight: Highlight) {
    if (!isHighlight(highlight)) throw new RangeError(`highlight must be 'default' or 'heatmap', got ${String(highlight)}`);
    this.#highlight = highlight;
    this.#highlightSelect.value = highlight;
    this.#content.setAttribute('data-highlight-mode', highlight);
  }

  /** Hides the highlight dropdown, e.g. when another component owns it. Reflects the `hide-highlight` attribute. */
  get hideHighlight(): boolean {
    return this.hasAttribute('hide-highlight');
  }

  set hideHighlight(hidden: boolean) {
    this.toggleAttribute('hide-highlight', hidden);
  }

  zoomIn(): void {
    this.zoom = this.#zoom * ZOOM_STEP;
  }

  zoomOut(): void {
    this.zoom = this.#zoom / ZOOM_STEP;
  }

  /** Shrinks the diagram to fit the viewport (never enlarges past 1). */
  fit(): void {
    const viewport = this.#viewport;
    if (viewport.clientWidth === 0) {
      this.#pendingFit = true;
      return;
    }
    this.#pendingFit = false;
    const { width, height } = this.#layout;
    this.#applyZoom(fitZoom({ width: viewport.clientWidth, height: viewport.clientHeight }, { width, height }));
    viewport.scrollTo(0, 0);
  }

  #render(layout: GraphLayout, data: GraphData): void {
    morphInnerHtml(this.#content, renderGraphHtml(applyGraphData(layout, data)));
    // Sized by the unzoomed layout, so zooming changes only what is inside the viewport
    this.#viewport.style.setProperty('--graph-natural-height', `${layout.height}px`);
    this.#paintSearch(layout);
    this.#paintSelection();
  }

  #paintSelection(): void {
    this.#content.querySelectorAll<HTMLElement>('[data-node]').forEach((node) => {
      node.toggleAttribute('data-selected', node.dataset.node === this.#selectedNode);
    });
  }

  #selectNode(id: string | null): void {
    if (id === this.#selectedNode) return;
    this.selectedNode = id;
    this.dispatchEvent(
      new CustomEvent<GraphNodeSelectEventDetail>('nodeselect', { detail: { node: id }, bubbles: true, composed: true })
    );
  }

  // Selection happens on release, not on click: a pan captures the pointer, which retargets the click to the viewport
  #onPress(event: PointerEvent): void {
    const press = this.#press;
    this.#press = null;
    if (press?.pointerId !== event.pointerId || !isClick(press, { x: event.clientX, y: event.clientY })) return;
    this.#selectNode(toggleNode(this.#selectedNode, press.node));
  }

  #onHighlightChange(): void {
    this.highlight = this.#highlightSelect.value as Highlight;
    this.dispatchEvent(
      new CustomEvent<GraphHighlightEventDetail>('highlightchange', {
        detail: { highlight: this.#highlight },
        bubbles: true,
        composed: true,
      })
    );
  }

  // Attributes only, so a data update re-applies the search without re-matching from the DOM
  #paintSearch(layout: GraphLayout): void {
    this.#searchMatches = matchGraph(layout, this.#searchQuery);
    const nodes = new Set(this.#searchMatches.nodes);
    const edges = new Set(this.#searchMatches.edges);
    this.#content.toggleAttribute('data-searching', normalizeQuery(this.#searchQuery) !== '');
    this.#content.querySelectorAll<HTMLElement>('[data-node]').forEach((node) => {
      node.toggleAttribute('data-match', nodes.has(node.dataset.node!));
    });
    this.#content.querySelectorAll<HTMLElement | SVGElement>('[data-edge], [data-edge-label]').forEach((edge) => {
      edge.toggleAttribute('data-match', edges.has(edge.dataset.edge ?? edge.dataset.edgeLabel!));
    });
  }

  #onSearchInput(): void {
    this.searchQuery = this.#searchInput.value;
    this.dispatchEvent(
      new CustomEvent<GraphSearchEventDetail>('searchchange', {
        detail: { query: this.#searchQuery, matches: this.#searchMatches },
        bubbles: true,
        composed: true,
      })
    );
  }

  #applyZoom(requested: number, anchor?: { x: number; y: number }): void {
    const zoom = clampZoom(requested, MIN_ZOOM, MAX_ZOOM);
    if (zoom !== this.#zoom) {
      const viewport = this.#viewport;
      const before = {
        x: { offset: viewport.scrollLeft, viewport: viewport.clientWidth, content: viewport.scrollWidth },
        y: { offset: viewport.scrollTop, viewport: viewport.clientHeight, content: viewport.scrollHeight },
      };
      this.#zoom = zoom;
      this.#content.style.setProperty('--graph-zoom', String(zoom));
      if (before.x.content > 0) {
        viewport.scrollLeft = anchoredScroll(before.x, viewport.scrollWidth, anchor?.x);
        viewport.scrollTop = anchoredScroll(before.y, viewport.scrollHeight, anchor?.y);
      }
    }
    this.#updateZoomButtons();
  }

  #updateZoomButtons(): void {
    this.#zoomOutButton.disabled = this.#zoom <= MIN_ZOOM;
    this.#zoomInButton.disabled = this.#zoom >= MAX_ZOOM;
  }

  #onPinchZoom(factor: number, clientX: number, clientY: number): void {
    const rect = this.#viewport.getBoundingClientRect();
    this.#pendingFit = false;
    this.#applyZoom(this.#zoom * factor, { x: clientX - rect.left, y: clientY - rect.top });
  }

  // Drag to pan with the mouse; touch and pen already pan natively through overflow scrolling
  #onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const node = (event.target as Element).closest<HTMLElement>('[data-node]');
    this.#press = node ? { pointerId: event.pointerId, node: node.dataset.node!, x: event.clientX, y: event.clientY } : null;
    if (event.pointerType !== 'mouse') return;
    const viewport = this.#viewport;
    if (viewport.scrollWidth <= viewport.clientWidth && viewport.scrollHeight <= viewport.clientHeight) return;
    this.#pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    viewport.setPointerCapture(event.pointerId);
    viewport.toggleAttribute('data-panning', true);
  }

  #onPointerMove(event: PointerEvent): void {
    if (this.#pan?.pointerId !== event.pointerId) return;
    this.#viewport.scrollLeft -= event.clientX - this.#pan.x;
    this.#viewport.scrollTop -= event.clientY - this.#pan.y;
    this.#pan = { ...this.#pan, x: event.clientX, y: event.clientY };
  }

  #endPan(event: PointerEvent): void {
    if (this.#pan?.pointerId !== event.pointerId) return;
    this.#pan = null;
    this.#viewport.toggleAttribute('data-panning', false);
  }
}

export function defineGraphElement(tagName: string = GRAPH_TAG_NAME): void {
  defineElement(tagName, GraphElement);
}

declare global {
  interface HTMLElementTagNameMap {
    [GRAPH_TAG_NAME]: GraphElement;
  }
}
