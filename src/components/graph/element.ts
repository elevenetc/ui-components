import css from './style.css?inline';
import { createShadowRoot, defineElement, upgradeProperties } from '../../shared/element.ts';
import { normalizeQuery } from '../../shared/search.ts';
import { anchoredScroll, clampZoom } from '../../shared/zoom.ts';
import { applyGraphData, layoutGraph, type GraphData, type GraphLayout, type GraphSpec } from './model.ts';
import { renderGraphHtml } from './render.ts';
import { matchGraph, NO_MATCHES, type GraphSearchMatches } from './search.ts';
import { fitZoom, MAX_ZOOM, MIN_ZOOM, wheelZoomFactor, ZOOM_STEP } from './zoom.ts';

export const GRAPH_TAG_NAME = 'graph-view';

// Static shell: rendered once, so controls keep focus and scroll position survives data updates
const SHELL_HTML =
  `<div data-root>` +
  `<div data-header>` +
  `<div data-title><slot name="title"></slot></div>` +
  `<input type="search" data-search placeholder="Search" aria-label="Search nodes" autocomplete="off" spellcheck="false">` +
  `<div data-controls role="group" aria-label="Zoom">` +
  `<button type="button" data-zoom="out" aria-label="Zoom out">−</button>` +
  `<button type="button" data-zoom="in" aria-label="Zoom in">+</button>` +
  `<button type="button" data-zoom="fit" aria-label="Fit to view">Fit</button>` +
  `</div>` +
  `</div>` +
  `<div data-viewport><div data-content></div></div>` +
  `</div>`;

/** Detail of `searchchange`. Not in `HTMLElementEventMap`: the timeline already types that name with its own detail. */
export interface GraphSearchEventDetail {
  query: string;
  matches: GraphSearchMatches;
}

const EMPTY_SPEC: GraphSpec = { groups: [] };

export class GraphElement extends HTMLElement {
  #spec: GraphSpec = EMPTY_SPEC;
  #data: GraphData = {};
  #layout: GraphLayout = layoutGraph(EMPTY_SPEC);
  #zoom = 1;
  #searchQuery = '';
  #searchMatches: GraphSearchMatches = NO_MATCHES;
  /** fit() called before the element had a size: applied on the first resize. */
  #pendingFit = false;
  #pan: { pointerId: number; x: number; y: number } | null = null;
  readonly #root: ShadowRoot;
  readonly #viewport: HTMLElement;
  readonly #content: HTMLElement;
  readonly #zoomOutButton: HTMLButtonElement;
  readonly #zoomInButton: HTMLButtonElement;
  readonly #searchInput: HTMLInputElement;
  readonly #resizeObserver = new ResizeObserver(() => {
    if (this.#pendingFit) this.fit();
  });

  constructor() {
    super();
    this.#root = createShadowRoot(this, css, SHELL_HTML);
    this.#viewport = this.#root.querySelector('[data-viewport]')!;
    this.#content = this.#root.querySelector('[data-content]')!;
    this.#zoomOutButton = this.#root.querySelector('[data-zoom="out"]')!;
    this.#zoomInButton = this.#root.querySelector('[data-zoom="in"]')!;
    this.#zoomOutButton.addEventListener('click', () => this.zoomOut());
    this.#zoomInButton.addEventListener('click', () => this.zoomIn());
    this.#root.querySelector('[data-zoom="fit"]')!.addEventListener('click', () => this.fit());
    this.#searchInput = this.#root.querySelector('[data-search]')!;
    this.#searchInput.addEventListener('input', () => this.#onSearchInput());
    // Not passive: ctrl/cmd + wheel (and trackpad pinch, which browsers report as ctrl + wheel) zooms instead
    this.#viewport.addEventListener('wheel', (event) => this.#onWheel(event), { passive: false });
    this.#viewport.addEventListener('pointerdown', (event) => this.#onPointerDown(event));
    this.#viewport.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    this.#viewport.addEventListener('pointerup', (event) => this.#endPan(event));
    this.#viewport.addEventListener('pointercancel', (event) => this.#endPan(event));
    this.#render(this.#layout, this.#data);
    this.#updateZoomButtons();
  }

  connectedCallback(): void {
    upgradeProperties<GraphElement>(this, ['spec', 'data', 'zoom', 'searchQuery', 'hideSearch']);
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
    // Lay out and render first: invalid input throws and leaves the previous state intact
    const layout = layoutGraph(spec);
    this.#render(layout, this.#data);
    this.#spec = spec;
    this.#layout = layout;
  }

  /** Runtime overlay keyed by node and edge id: states, labels, badges. */
  get data(): GraphData {
    return this.#data;
  }

  set data(data: GraphData) {
    this.#render(this.#layout, data);
    this.#data = data;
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
    this.#content.innerHTML = renderGraphHtml(applyGraphData(layout, data));
    // Sized by the unzoomed layout, so zooming changes only what is inside the viewport
    this.#viewport.style.setProperty('--graph-natural-height', `${layout.height}px`);
    this.#paintSearch(layout);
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

  #onWheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) return; // plain wheel scrolls natively
    event.preventDefault();
    const rect = this.#viewport.getBoundingClientRect();
    this.#pendingFit = false;
    this.#applyZoom(this.#zoom * wheelZoomFactor(event), { x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  // Drag to pan with the mouse; touch and pen already pan natively through overflow scrolling
  #onPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const viewport = this.#viewport;
    const rect = viewport.getBoundingClientRect();
    // Presses on the scrollbars belong to the scrollbars
    if (event.clientX - rect.left > viewport.clientWidth || event.clientY - rect.top > viewport.clientHeight) return;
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
