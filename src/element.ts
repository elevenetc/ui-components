import css from './style.css?inline';
import { HIDDEN, joinAttribute, resolveCollisions, resolveTickCollisions, type HorizontalRect } from './collisions.ts';
import { formatDuration, type TickFormatter } from './format.ts';
import { layoutTimeline, type TimelineNode } from './model.ts';
import { renderTimelineHtml } from './render.ts';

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

type UpgradableProperty = 'nodes' | 'formatTick';
const UPGRADABLE_PROPERTIES: readonly UpgradableProperty[] = ['nodes', 'formatTick'];

export class TimelineElement extends HTMLElement {
  #nodes: readonly TimelineNode[] = [];
  #formatTick: TickFormatter = formatDuration;
  readonly #root: ShadowRoot;
  // Collisions depend on rendered pixel width, so they are recomputed whenever the size changes
  readonly #resizeObserver = new ResizeObserver(() => this.#resolveCollisions());
  #collisionsFrame = 0;

  constructor() {
    super();
    this.#root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    if (canAdoptStyleSheets) {
      this.#root.adoptedStyleSheets = [getSharedSheet()];
    }
    this.#render(this.#nodes, this.#formatTick);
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

  #render(nodes: readonly TimelineNode[], formatTick: TickFormatter): void {
    const html = renderTimelineHtml(layoutTimeline(nodes), formatTick);
    const styleFallback = canAdoptStyleSheets ? '' : `<style>${css}</style>`;
    this.#root.innerHTML = styleFallback + html;
    this.#scheduleCollisions();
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
