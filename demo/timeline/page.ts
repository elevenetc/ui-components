import { composeTimeline, defineTimelineElement } from '../../src/components/timeline/index.ts';
import { demoCases, type DemoCase } from './cases.ts';

defineTimelineElement();

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const meta = document.createElement('p');
  const selection = document.createElement('p');
  const nodeSelection = document.createElement('p');
  const timeline = document.createElement('timeline-view');

  heading.textContent = demoCase.title;
  heading.slot = 'title';
  meta.className = 'meta';
  if (demoCase.hostStyle) timeline.setAttribute('style', demoCase.hostStyle);
  if (demoCase.details) timeline.details = true;
  if (demoCase.hideSearch) timeline.hideSearch = true;
  if (demoCase.detailsEmpty) {
    const empty = document.createElement('span');
    empty.slot = 'details-empty';
    empty.textContent = demoCase.detailsEmpty;
    timeline.append(empty);
  }
  selection.className = 'meta';
  nodeSelection.className = 'meta';
  timeline.append(heading);
  section.append(timeline, meta, selection, nodeSelection);
  // Formatted with the case's own formatter, so epoch cases show clock time
  const showSelection = (): void => {
    const time = timeline.selectedTime;
    selection.textContent =
      time === null
        ? 'Time cursor: hover the ruler, click to pin'
        : `Pinned: ${timeline.formatTime(time - composeTimeline(timeline.tracks).origin, time)}`;
  };
  timeline.addEventListener('timeselect', showSelection);
  const showNodeSelection = (): void => {
    const ref = timeline.selectedNode;
    const node = ref && timeline.tracks[ref.track]?.nodes[ref.index];
    nodeSelection.textContent = node
      ? `Selected node: "${node.name}" (track ${ref.track}, index ${ref.index})`
      : 'Node: hover to highlight, click to select';
  };
  timeline.addEventListener('nodeselect', showNodeSelection);
  const search = document.createElement('p');
  search.className = 'meta';
  section.append(search);
  const showSearch = (): void => {
    const count = timeline.searchMatches.length;
    search.textContent = timeline.searchQuery.trim()
      ? `Search "${timeline.searchQuery}": ${count} match${count === 1 ? '' : 'es'}`
      : 'Search: type in the field next to the zoom buttons';
  };
  timeline.addEventListener('searchchange', showSearch);

  const startedAt = performance.now();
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
    showSelection();
    showNodeSelection();
    showSearch();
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
