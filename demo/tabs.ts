export interface DemoPage {
  mount(container: HTMLElement): void;
}

export interface DemoTab {
  /** Value of the `?tab=` URL parameter. */
  id: string;
  title: string;
  /** Lazy, so each component's code loads only when its tab opens. */
  load(): Promise<DemoPage>;
}

export const tabs: readonly DemoTab[] = [
  { id: 'timeline', title: 'Timeline', load: () => import('./timeline/page.ts') },
  { id: 'compare', title: 'Timeline compare', load: () => import('./timeline-compare/page.ts') },
  { id: 'graph', title: 'Graph', load: () => import('./graph/page.ts') },
  { id: 'flow', title: 'Graph + timeline', load: () => import('./flow/page.ts') },
];
