import { defineTimelineElement } from '../../src/components/timeline/index.ts';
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
    if (demoCase.tracks) timeline.tracks = demoCase.tracks;
    else timeline.nodes = demoCase.nodes ?? [];
    const elapsed = (performance.now() - startedAt).toFixed(1);
    const count = timeline.tracks.reduce((sum, track) => sum + track.nodes.length, 0);
    const tracks = timeline.tracks.length > 1 ? `${timeline.tracks.length} tracks, ` : '';
    meta.textContent = [demoCase.note, `${tracks}${count} node${count === 1 ? '' : 's'}, rendered in ${elapsed} ms`]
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
