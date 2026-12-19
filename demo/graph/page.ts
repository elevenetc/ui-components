import { defineGraphElement } from '../../src/components/graph/index.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineGraphElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const meta = document.createElement('p');
  const graph = document.createElement('graph-view');

  heading.textContent = demoCase.title;
  meta.className = 'meta';
  if (demoCase.hostStyle) graph.setAttribute('style', demoCase.hostStyle);
  section.append(heading, graph, meta);

  const startedAt = performance.now();
  try {
    graph.spec = demoCase.spec;
    if (demoCase.data) graph.data = demoCase.data;
    if (demoCase.fit) graph.fit();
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
