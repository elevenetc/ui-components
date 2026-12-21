import { defineGraphElement } from '../../src/components/graph/index.ts';
import { errorMessage } from '../error.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineGraphElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const graph = document.createElement('graph-view');

  heading.textContent = demoCase.title;
  heading.slot = 'title';
  if (demoCase.hostStyle) graph.setAttribute('style', demoCase.hostStyle);
  if (demoCase.hideSearch) graph.hideSearch = true;
  graph.append(heading);
  section.append(graph);

  try {
    graph.spec = demoCase.spec;
    if (demoCase.data) graph.data = demoCase.data;
    if (demoCase.searchQuery) graph.searchQuery = demoCase.searchQuery;
    if (demoCase.selectedNode) graph.selectedNode = demoCase.selectedNode;
    if (demoCase.highlight) graph.highlight = demoCase.highlight;
    if (demoCase.fit) graph.fit();
  } catch (error) {
    section.append(errorMessage(error));
  }
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...demoCases.map(renderCase));
}
