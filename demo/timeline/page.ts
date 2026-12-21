import { defineTimelineElement } from '../../src/components/timeline/index.ts';
import { errorMessage } from '../error.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineTimelineElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const timeline = document.createElement('timeline-view');

  heading.textContent = demoCase.title;
  heading.slot = 'title';
  if (demoCase.hostStyle) timeline.setAttribute('style', demoCase.hostStyle);
  if (demoCase.details) timeline.details = true;
  if (demoCase.hideSearch) timeline.hideSearch = true;
  if (demoCase.detailsEmpty) {
    const empty = document.createElement('span');
    empty.slot = 'details-empty';
    empty.textContent = demoCase.detailsEmpty;
    timeline.append(empty);
  }
  timeline.append(heading);
  section.append(timeline);

  try {
    if (demoCase.formatTime) timeline.formatTime = demoCase.formatTime;
    if (demoCase.timeUnit) timeline.timeUnit = demoCase.timeUnit;
    if (demoCase.tracks) timeline.tracks = demoCase.tracks;
    else timeline.nodes = demoCase.nodes ?? [];
    if (demoCase.zoom) timeline.zoom = demoCase.zoom;
    if (demoCase.selectedTime !== undefined) timeline.selectedTime = demoCase.selectedTime;
    if (demoCase.selectedNode) timeline.selectedNode = demoCase.selectedNode;
    if (demoCase.highlight) timeline.highlight = demoCase.highlight;
    if (demoCase.sort) timeline.sort = demoCase.sort;
    if (demoCase.searchQuery) timeline.searchQuery = demoCase.searchQuery;
  } catch (error) {
    section.append(errorMessage(error));
  }
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...demoCases.map(renderCase));
}
