import { composeTimeline, defineTimelineElement } from '../../src/components/timeline/index.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineTimelineElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const meta = document.createElement('p');
  const selection = document.createElement('p');
  const timeline = document.createElement('timeline-view');

  heading.textContent = demoCase.title;
  heading.slot = 'title';
  meta.className = 'meta';
  if (demoCase.hostStyle) timeline.setAttribute('style', demoCase.hostStyle);
  selection.className = 'meta';
  timeline.append(heading);
  section.append(timeline, meta, selection);
  // Formatted with the case's own formatter, so epoch cases show clock time
  const showSelection = (): void => {
    const time = timeline.selectedTime;
    selection.textContent =
      time === null
        ? 'Time cursor: hover the ruler, click to pin'
        : `Pinned: ${timeline.formatTime(time - composeTimeline(timeline.tracks).origin, time)}`;
  };
  timeline.addEventListener('timeselect', showSelection);

  const startedAt = performance.now();
  try {
    if (demoCase.formatTime) timeline.formatTime = demoCase.formatTime;
    if (demoCase.timeUnit) timeline.timeUnit = demoCase.timeUnit;
    if (demoCase.tracks) timeline.tracks = demoCase.tracks;
    else timeline.nodes = demoCase.nodes ?? [];
    if (demoCase.selectedTime !== undefined) timeline.selectedTime = demoCase.selectedTime;
    showSelection();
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
