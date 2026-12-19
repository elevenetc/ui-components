import css from './style.css?inline';
import { layoutTimeline, type TimelineNode } from './model.ts';
import { renderTimelineHtml } from './render.ts';
import { HIDDEN, joinAttribute, resolveCollisions } from './collisions.ts';

export const TIMELINE_TAG_NAME = 'timeline-view';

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

export class TimelineElement extends HTMLElement {
  #nodes: readonly TimelineNode[] = [];
  readonly #root: ShadowRoot;
  // Collisions depend on rendered pixel width, so joins are recomputed whenever the size changes
  readonly #resizeObserver = new ResizeObserver(() => this.#updateJoins());
  #joinsFrame = 0;

  constructor() {
    super();
    this.#root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    if (canAdoptStyleSheets) {
      this.#root.adoptedStyleSheets = [getSharedSheet()];
    }
    this.#render(this.#nodes);
  }

  connectedCallback(): void {
    // `nodes` assigned before the element was defined is an own property that shadows the setter
    if (Object.hasOwn(this, 'nodes')) {
      const nodes = (this as { nodes: readonly TimelineNode[] }).nodes;
      delete (this as Partial<{ nodes: unknown }>).nodes;
      this.nodes = nodes;
    }
    this.#resizeObserver.observe(this);
  }

  disconnectedCallback(): void {
    this.#resizeObserver.disconnect();
    cancelAnimationFrame(this.#joinsFrame);
    this.#joinsFrame = 0;
  }

  get nodes(): readonly TimelineNode[] {
    return this.#nodes;
  }

  set nodes(nodes: readonly TimelineNode[]) {
    // Render first: invalid input throws and leaves the previous state intact
    this.#render(nodes);
    this.#nodes = nodes;
  }

  #render(nodes: readonly TimelineNode[]): void {
    const html = renderTimelineHtml(layoutTimeline(nodes));
    const styleFallback = canAdoptStyleSheets ? '' : `<style>${css}</style>`;
    this.#root.innerHTML = styleFallback + html;
    this.#scheduleJoins();
  }

  // Batched into one frame: several renders in a row cost a single layout read
  #scheduleJoins(): void {
    if (this.#joinsFrame !== 0 || !this.isConnected) return;
    this.#joinsFrame = requestAnimationFrame(() => {
      this.#joinsFrame = 0;
      this.#updateJoins();
    });
  }

  #updateJoins(): void {
    const lane = this.#root.querySelector<HTMLElement>('[data-lane]');
    if (lane === null || lane.clientWidth === 0) return;

    const nodes = [...lane.querySelectorAll<HTMLElement>('[data-timeline-node]')];
    // Measure the natural geometry: extensions from the previous pass would read as already-flush neighbours
    nodes.forEach((node) => node.style.removeProperty('--join-extend'));
    // The lane's negative inline margin is half the gap, already resolved to px
    const gapPx = -2 * parseFloat(getComputedStyle(lane).marginLeft);
    // Rects are in visual px (ancestor zoom/transform scale them); gap and extensions are CSS px
    const laneRect = lane.getBoundingClientRect();
    const scale = laneRect.width / lane.offsetWidth || 1;
    // Hidden nodes use visibility (not display), so they keep their geometry for the next measurement
    const { flags, extend } = resolveCollisions(
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { left: (rect.left - laneRect.left) / scale, right: (rect.right - laneRect.left) / scale };
      }),
      gapPx
    );

    nodes.forEach((node, index) => {
      const nodeFlags = flags[index]!;
      node.toggleAttribute('data-hidden', (nodeFlags & HIDDEN) !== 0);
      const join = joinAttribute(nodeFlags);
      if (join === null) node.removeAttribute('data-join');
      else node.setAttribute('data-join', join);
      if (extend[index]! > 0) node.style.setProperty('--join-extend', `${extend[index]}px`);
    });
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
