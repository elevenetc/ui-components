import css from './style.css?inline';
import { HIDDEN, joinAttribute, resolveCollisions, resolveTickCollisions, type HorizontalRect } from './collisions.ts';
import { formatDuration, type TickFormatter } from './format.ts';
import { layoutTimeline, type TimelineNode } from './model.ts';
import { renderTimelineHtml } from './render.ts';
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

type UpgradableProperty = 'nodes' | 'formatTick' | 'zoom';
const UPGRADABLE_PROPERTIES: readonly UpgradableProperty[] = ['nodes', 'formatTick', 'zoom'];

// Static shell: rendered once, so controls keep focus and scroll position survives data updates
const SHELL_HTML =
  `<div data-root>` +
  `<div data-scroll>` +
  `<div data-bar-frame><div data-bar-viewport><div data-bar-content></div></div></div>` +
  `<div data-ruler-viewport><div data-ruler-content></div></div>` +
  `</div>` +
  `<div data-controls role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" aria-label="Zoom out">\u2212</button>` +
  `<button type="button" data-zoom="in" aria-label="Zoom in">+</button>` +
  `</div>` +
  `</div>`;

export class TimelineElement extends HTMLElement {
  #nodes: readonly TimelineNode[] = [];
  #formatTick: TickFormatter = formatDuration;
  #zoom = 1;
  readonly #root: ShadowRoot;
  readonly #scroll: HTMLElement;
  /** Primary scroller, inset in the fixed rounded frame; its own rounded corners clip cut-off nodes. */
  readonly #barViewport: HTMLElement;
  readonly #barContent: HTMLElement;
  /** Shows the scrollbar; kept in sync with the bar viewport. */
  readonly #rulerViewport: HTMLElement;
  readonly #rulerContent: HTMLElement;
  readonly #scrollSync: ScrollSync;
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
    this.#barViewport = this.#root.querySelector('[data-bar-viewport]')!;
    this.#barContent = this.#root.querySelector('[data-bar-content]')!;
    this.#rulerViewport = this.#root.querySelector('[data-ruler-viewport]')!;
    this.#rulerContent = this.#root.querySelector('[data-ruler-content]')!;
    this.#scrollSync = createScrollSync(this.#barViewport, this.#rulerViewport);
    this.#zoomOutButton = this.#root.querySelector('[data-zoom="out"]')!;
    this.#zoomInButton = this.#root.querySelector('[data-zoom="in"]')!;
    this.#zoomOutButton.addEventListener('click', () => this.zoomOut());
    this.#zoomInButton.addEventListener('click', () => this.zoomIn());
    this.#render(this.#nodes, this.#formatTick);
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

  get nodes(): readonly TimelineNode[] {
    return this.#nodes;
  }

  set nodes(nodes: readonly TimelineNode[]) {
    // Render first: invalid input throws and leaves the previous state intact
    this.#render(nodes, this.#formatTick);
    this.#nodes = nodes;
  }

  get formatTick(): TickFormatter {
    return this.#formatTick;
  }

  set formatTick(formatTick: TickFormatter) {
    this.#render(this.#nodes, formatTick);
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

  #render(nodes: readonly TimelineNode[], formatTick: TickFormatter): void {
    const { bar, ruler } = renderTimelineHtml(layoutTimeline(nodes), formatTick);
    this.#barContent.innerHTML = bar;
    this.#rulerContent.innerHTML = ruler;
    this.#scheduleCollisions();
  }

  #maxZoom(): number {
    // Not laid out yet: keep the requested zoom, it is clamped on the first resize
    const width = this.#barViewport.clientWidth;
    return width > 0 ? maxZoomFor(width) : Number.POSITIVE_INFINITY;
  }

  #applyZoom(requested: number): void {
    const zoom = clampZoom(requested, this.#maxZoom());
    if (zoom !== this.#zoom) {
      const viewport = this.#barViewport;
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
    const lane = this.#root.querySelector<HTMLElement>('[data-lane]');
    if (lane === null || lane.clientWidth === 0) return;

    const nodes = [...lane.querySelectorAll<HTMLElement>('[data-timeline-node]')];
    const ticks = [...this.#root.querySelectorAll<HTMLElement>('[data-tick]')];
    // Measure the natural geometry: extensions from the previous pass would read as already-flush neighbours
    nodes.forEach((node) => node.style.removeProperty('--join-extend'));

    // The lane's negative inline margin is half the gap, already resolved to px
    const gapPx = -2 * parseFloat(getComputedStyle(lane).marginLeft);
    // Rects are in visual px (ancestor zoom/transform scale them); gap and extensions are CSS px
    const laneRect = lane.getBoundingClientRect();
    const scale = laneRect.width / lane.offsetWidth || 1;
    // Hidden nodes and ticks use visibility (not display), so they keep their geometry for the next measurement
    const measure = (element: HTMLElement): HorizontalRect => {
      const rect = element.getBoundingClientRect();
      return { left: (rect.left - laneRect.left) / scale, right: (rect.right - laneRect.left) / scale };
    };

    const { flags, extend } = resolveCollisions(nodes.map(measure), gapPx);
    const hiddenTicks = resolveTickCollisions(ticks.map(measure), TICK_SPACING_PX);

    nodes.forEach((node, index) => {
      const nodeFlags = flags[index]!;
      node.toggleAttribute('data-hidden', (nodeFlags & HIDDEN) !== 0);
      const join = joinAttribute(nodeFlags);
      if (join === null) node.removeAttribute('data-join');
      else node.setAttribute('data-join', join);
      if (extend[index]! > 0) node.style.setProperty('--join-extend', `${extend[index]}px`);
    });
    ticks.forEach((tick, index) => tick.toggleAttribute('data-hidden', hiddenTicks[index] === 1));
  }
}

interface ScrollSync {
  scrollTo(scrollLeft: number): void;
}

/**
 * Keeps two horizontal scrollers at the same scrollLeft. Scroll events are async, so events caused by our own
 * writes are recognised by their expected value and ignored; otherwise a stale queued event could undo a newer scroll.
 */
function createScrollSync(first: HTMLElement, second: HTMLElement): ScrollSync {
  const expected = new Map<HTMLElement, number>();

  const write = (element: HTMLElement, scrollLeft: number): void => {
    if (element.scrollLeft === scrollLeft) return; // no event will fire
    element.scrollLeft = scrollLeft;
    expected.set(element, element.scrollLeft); // read back: the browser clamps and rounds
  };

  const mirror = (source: HTMLElement, target: HTMLElement) => (): void => {
    const own = expected.get(source);
    expected.delete(source);
    if (own === source.scrollLeft) return;
    write(target, source.scrollLeft);
  };

  first.addEventListener('scroll', mirror(first, second), { passive: true });
  second.addEventListener('scroll', mirror(second, first), { passive: true });

  return {
    scrollTo(scrollLeft) {
      write(first, scrollLeft);
      write(second, scrollLeft);
    },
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
