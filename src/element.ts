import css from './style.css?inline';
import { HIDDEN, joinAttribute, resolveCollisions, resolveTickCollisions, type HorizontalRect } from './collisions.ts';
import { formatDuration, type TickFormatter } from './format.ts';
import { composeTimeline, type TimelineNode, type TimelineTrack } from './model.ts';
import { renderTimelineHtml } from './render.ts';
import { createScrollSync } from './scrollSync.ts';
import { horizontalWheelDelta } from './wheel.ts';
import { anchoredScrollLeft, clampZoom, maxZoomFor, ZOOM_STEP } from './zoom.ts';

export const TIMELINE_TAG_NAME = 'timeline-view';

const TICK_SPACING_PX = 8;

const canAdoptStyleSheets =
  typeof CSSStyleSheet !== 'undefined' &&
  'replaceSync' in CSSStyleSheet.prototype &&
  'adoptedStyleSheets' in ShadowRoot.prototype;

let sharedSheet: CSSStyleSheet | undefined;

function getSharedSheet(): CSSStyleSheet {
  if (sharedSheet === undefined) {
    sharedSheet = new CSSStyleSheet();
    sharedSheet.replaceSync(css);
  }
  return sharedSheet;
}

type UpgradableProperty = 'tracks' | 'nodes' | 'formatTick' | 'zoom';
const UPGRADABLE_PROPERTIES: readonly UpgradableProperty[] = ['tracks', 'nodes', 'formatTick', 'zoom'];

// Static shell: rendered once, so controls keep focus and scroll position survives data updates
const SHELL_HTML =
  `<div data-root>` +
  `<div data-scroll>` +
  `<div data-bars></div>` +
  `<div data-ruler-viewport><div data-ruler-content></div></div>` +
  `</div>` +
  `<div data-controls role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" aria-label="Zoom out">\u2212</button>` +
  `<button type="button" data-zoom="in" aria-label="Zoom in">+</button>` +
  `</div>` +
  `</div>`;

export class TimelineElement extends HTMLElement {
  #tracks: readonly TimelineTrack[] = [{ nodes: [] }];
  #formatTick: TickFormatter = formatDuration;
  #zoom = 1;
  readonly #root: ShadowRoot;
  readonly #scroll: HTMLElement;
  /** One fixed rounded frame per track, each with an inset scroller whose rounded corners clip cut-off nodes. */
  readonly #bars: HTMLElement;
  /** Shared by all tracks; the primary scroller and the only one with a visible scrollbar. */
  readonly #rulerViewport: HTMLElement;
  readonly #rulerContent: HTMLElement;
  readonly #scrollSync = createScrollSync();
  readonly #zoomOutButton: HTMLButtonElement;
  readonly #zoomInButton: HTMLButtonElement;
  // Collisions and the zoom limit depend on rendered pixel width, so both are refreshed whenever the size changes
  readonly #resizeObserver = new ResizeObserver(() => {
    this.#applyZoom(this.#zoom);
  });
  #collisionsFrame = 0;

  constructor() {
    super();
    this.#root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    if (canAdoptStyleSheets) {
      this.#root.adoptedStyleSheets = [getSharedSheet()];
    }
    this.#root.innerHTML = (canAdoptStyleSheets ? '' : `<style>${css}</style>`) + SHELL_HTML;
    this.#scroll = this.#root.querySelector('[data-scroll]')!;
    this.#bars = this.#root.querySelector('[data-bars]')!;
    this.#rulerViewport = this.#root.querySelector('[data-ruler-viewport]')!;
    this.#rulerContent = this.#root.querySelector('[data-ruler-content]')!;
    this.#zoomOutButton = this.#root.querySelector('[data-zoom="out"]')!;
    this.#zoomInButton = this.#root.querySelector('[data-zoom="in"]')!;
    this.#zoomOutButton.addEventListener('click', () => this.zoomOut());
    this.#zoomInButton.addEventListener('click', () => this.zoomIn());
    // Not passive: horizontal gestures are taken over (preventDefault) so they scroll from anywhere in the component
    this.#root.querySelector('[data-root]')!.addEventListener('wheel', (event) => this.#onWheel(event as WheelEvent), {
      passive: false,
    });
    this.#render(this.#tracks, this.#formatTick);
    this.#updateZoomButtons();
  }

  connectedCallback(): void {
    // Properties assigned before the element was defined are own properties that shadow the setters
    UPGRADABLE_PROPERTIES.forEach((property) => {
      if (!Object.hasOwn(this, property)) return;
      const value = this[property];
      delete (this as Partial<Record<UpgradableProperty, unknown>>)[property];
      (this as Record<UpgradableProperty, unknown>)[property] = value;
    });
    this.#resizeObserver.observe(this);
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
    // Render first: invalid input throws and leaves the previous state intact
    this.#render(tracks, this.#formatTick);
    this.#tracks = tracks;
  }

  /** Shorthand for a single track. Reads the first track's nodes. */
  get nodes(): readonly TimelineNode[] {
    return this.#tracks[0]?.nodes ?? [];
  }

  set nodes(nodes: readonly TimelineNode[]) {
    this.tracks = [{ nodes }];
  }

  get formatTick(): TickFormatter {
    return this.#formatTick;
  }

  set formatTick(formatTick: TickFormatter) {
    this.#render(this.#tracks, formatTick);
    this.#formatTick = formatTick;
  }

  /** Content width multiplier: 1 fits the whole timeline, each step doubles it. */
  get zoom(): number {
    return this.#zoom;
  }

  set zoom(zoom: number) {
    this.#applyZoom(zoom);
  }

  zoomIn(): void {
    this.#applyZoom(this.#zoom * ZOOM_STEP);
  }

  zoomOut(): void {
    this.#applyZoom(this.#zoom / ZOOM_STEP);
  }

  #render(tracks: readonly TimelineTrack[], formatTick: TickFormatter): void {
    const { bars, ruler } = renderTimelineHtml(composeTimeline(tracks), formatTick);
    // The ruler viewport survives re-renders, so it carries the scroll position over to the new bars
    const scrollLeft = this.#rulerViewport.scrollLeft;
    this.#bars.innerHTML = bars;
    this.#rulerContent.innerHTML = ruler;
    this.#scrollSync.setElements([
      this.#rulerViewport,
      ...this.#bars.querySelectorAll<HTMLElement>('[data-bar-viewport]'),
    ]);
    if (scrollLeft > 0) this.#scrollSync.scrollTo(scrollLeft);
    this.#scheduleCollisions();
  }

  /**
   * Native wheel scrolling only works over a scroller, not over the gaps between bars, frame padding or controls.
   * Horizontal gestures anywhere in the component drive the shared scroll instead; the sync mirrors it to every row.
   */
  #onWheel(event: WheelEvent): void {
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

  #applyZoom(requested: number): void {
    const zoom = clampZoom(requested, this.#maxZoom());
    if (zoom !== this.#zoom) {
      const viewport = this.#rulerViewport;
      const before = {
        scrollLeft: viewport.scrollLeft,
        clientWidth: viewport.clientWidth,
        scrollWidth: viewport.scrollWidth,
      };
      this.#zoom = zoom;
      this.#scroll.style.setProperty('--zoom', String(zoom));
      if (before.scrollWidth > 0) {
        this.#scrollSync.scrollTo(anchoredScrollLeft(before, viewport.scrollWidth));
      }
    }
    this.#updateZoomButtons();
    // Synchronous: layout is already fresh, and a frame with stale joins/extensions would flicker
    this.#resolveCollisions();
  }

  #updateZoomButtons(): void {
    this.#zoomOutButton.disabled = this.#zoom <= 1;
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
    const ticks = [...ruler.querySelectorAll<HTMLElement>('[data-tick]')];
    // Measure the natural geometry: extensions from the previous pass would read as already-flush neighbours
    laneNodes.flat().forEach((node) => node.style.removeProperty('--join-extend'));

    // The ruler's negative inline margin is half the gap (same as the lanes), already resolved to px
    const gapPx = -2 * parseFloat(getComputedStyle(ruler).marginLeft);

    // Each track resolves its own collisions; the ruler resolves its labels once for all tracks
    lanes.forEach((lane, laneIndex) => {
      const nodes = laneNodes[laneIndex]!;
      const { flags, extend } = resolveCollisions(nodes.map(measureWithin(lane)), gapPx);
      nodes.forEach((node, index) => {
        const nodeFlags = flags[index]!;
        node.toggleAttribute('data-hidden', (nodeFlags & HIDDEN) !== 0);
        const join = joinAttribute(nodeFlags);
        if (join === null) node.removeAttribute('data-join');
        else node.setAttribute('data-join', join);
        if (extend[index]! > 0) node.style.setProperty('--join-extend', `${extend[index]}px`);
      });
    });

    const hiddenTicks = resolveTickCollisions(ticks.map(measureWithin(ruler)), TICK_SPACING_PX);
    ticks.forEach((tick, index) => tick.toggleAttribute('data-hidden', hiddenTicks[index] === 1));
  }
}

/**
 * Horizontal rect relative to `container`, in CSS px. getBoundingClientRect is in visual px
 * (ancestor zoom/transform scale it), while gaps and extensions are CSS px.
 * Hidden nodes and ticks use visibility (not display), so they keep their geometry for the next measurement.
 */
function measureWithin(container: HTMLElement): (element: HTMLElement) => HorizontalRect {
  const containerRect = container.getBoundingClientRect();
  const scale = containerRect.width / container.offsetWidth || 1;
  return (element) => {
    const rect = element.getBoundingClientRect();
    return { left: (rect.left - containerRect.left) / scale, right: (rect.right - containerRect.left) / scale };
  };
}

export function defineTimelineElement(tagName: string = TIMELINE_TAG_NAME): void {
  if (customElements.get(tagName) === undefined) {
    customElements.define(tagName, TimelineElement);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [TIMELINE_TAG_NAME]: TimelineElement;
  }
}
