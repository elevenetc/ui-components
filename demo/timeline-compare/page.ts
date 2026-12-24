import { defineTimelineCompareElement, type CompareRun } from '../../src/components/timeline-compare/index.ts';
import { compareCases, type CompareDemoCase } from './cases.ts';
import { DELIVERY_SOURCES } from './fixture.ts';

defineTimelineCompareElement();

function renderCase(demoCase: CompareDemoCase): HTMLElement {
  const section = document.createElement('section');
  const compare = document.createElement('timeline-compare');
  const heading = document.createElement('h2');
  heading.slot = 'title';
  heading.textContent = demoCase.title;
  compare.append(heading);
  compare.noun = 'order';
  if (demoCase.note) {
    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = demoCase.note;
    section.append(note);
  }
  section.append(compare);

  compare.sources = DELIVERY_SOURCES;
  compare.groups = demoCase.data.groups;
  compare.runs = (demoCase.runs as readonly CompareRun[] | undefined) ?? demoCase.data.runs;
  compare.groupA = demoCase.groupA;
  if (demoCase.groupB) compare.groupB = demoCase.groupB;
  if (demoCase.run) compare.selectedRun = demoCase.run;
  compare.mode = demoCase.mode;
  if (demoCase.lanes) compare.openLanes = demoCase.lanes;
  if (demoCase.zoom) compare.zoom = demoCase.zoom;
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...compareCases.map(renderCase));
}
