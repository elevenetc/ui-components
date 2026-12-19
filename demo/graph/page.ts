import { defineGraphElement } from '../../src/components/graph/index.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineGraphElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const meta = document.createElement('p');
  const graph = document.createElement('graph-view');

  heading.textContent = demoCase.title;
  heading.slot = 'title';
  meta.className = 'meta';
  if (demoCase.hostStyle) graph.setAttribute('style', demoCase.hostStyle);
  if (demoCase.hideSearch) graph.hideSearch = true;
  graph.append(heading);
  const search = document.createElement('p');
  search.className = 'meta';
  const showSearch = (): void => {
    const count = graph.searchMatches.nodes.length;
    search.textContent = graph.searchQuery.trim()
      ? `Search "${graph.searchQuery}": ${count} node${count === 1 ? '' : 's'}`
      : 'Search: type in the field next to the zoom buttons';
  };
  graph.addEventListener('searchchange', showSearch);
  const selection = document.createElement('p');
  selection.className = 'meta';
  const showSelection = (): void => {
    selection.textContent = graph.selectedNode === null ? 'Node: click to select' : `Selected node: "${graph.selectedNode}"`;
  };
  graph.addEventListener('nodeselect', showSelection);
  section.append(graph, meta, selection);
  if (!demoCase.hideSearch) section.append(search);

  const startedAt = performance.now();
  try {
    graph.spec = demoCase.spec;
    if (demoCase.data) graph.data = demoCase.data;
    if (demoCase.searchQuery) graph.searchQuery = demoCase.searchQuery;
    if (demoCase.selectedNode) graph.selectedNode = demoCase.selectedNode;
    if (demoCase.highlight) graph.highlight = demoCase.highlight;
    if (demoCase.fit) graph.fit();
    showSearch();
    showSelection();
    const elapsed = (performance.now() - startedAt).toFixed(1);
    const nodes = graph.spec.groups.reduce((sum, group) => sum + group.nodes.length, 0);
    const edges = graph.spec.edges?.length ?? 0;
    meta.textContent = [demoCase.note, `${nodes} nodes, ${edges} edges, rendered in ${elapsed} ms`]
      .filter(Boolean)
      .join(' · ');
  } catch (error) {
    meta.textContent = [demoCase.note, `Error: ${(error as Error).message}`].filter(Boolean).join(' · ');
    meta.classList.add('error');
  }
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...demoCases.map(renderCase));
}
