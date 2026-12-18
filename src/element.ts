import css from './style.css?inline';
import { layoutTimeline, type TimelineNode } from './model.ts';
import { renderTimelineHtml } from './render.ts';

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
