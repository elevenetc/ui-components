import { defineTimelineElement } from '../src/index.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineTimelineElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const meta = document.createElement('p');
  const timeline = document.createElement('timeline-view');

  heading.textContent = demoCase.title;
  meta.className = 'meta';
  if (demoCase.hostStyle) timeline.setAttribute('style', demoCase.hostStyle);
  section.append(heading, timeline, meta);

  const startedAt = performance.now();
  try {
    if (demoCase.formatTick) timeline.formatTick = demoCase.formatTick;
    timeline.nodes = demoCase.nodes;
    const elapsed = (performance.now() - startedAt).toFixed(1);
    meta.textContent = [demoCase.note, `${demoCase.nodes.length} node${demoCase.nodes.length === 1 ? '' : 's'}, rendered in ${elapsed} ms`]
      .filter(Boolean)
      .join(' · ');
  } catch (error) {
    meta.textContent = [demoCase.note, `Error: ${(error as Error).message}`].filter(Boolean).join(' · ');
    meta.classList.add('error');
  }
  return section;
}

document.getElementById('cases')!.append(...demoCases.map(renderCase));
