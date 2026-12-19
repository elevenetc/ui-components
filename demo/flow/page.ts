import { defineGraphElement } from '../../src/components/graph/index.ts';
import { defineTimelineElement } from '../../src/components/timeline/index.ts';
import { demoCases, type DemoCase } from './cases.ts';
import { flowGraphData, flowTimeline, nodeIdAt, type FlowFocus } from './flow.ts';

defineGraphElement();
defineTimelineElement();

function slotTitle(text: string): HTMLElement {
  const title = document.createElement('h2');
  title.slot = 'title';
  title.textContent = text;
  return title;
}

function renderCase(demoCase: DemoCase): HTMLElement {
  const section = document.createElement('section');
  const graph = document.createElement('graph-view');
  const timeline = document.createElement('timeline-view');
  const meta = document.createElement('p');
  const status = document.createElement('p');

  graph.append(slotTitle(demoCase.title));
  // One search for both: the graph's field drives the timeline, whose own field is hidden
  timeline.hideSearch = true;
  timeline.details = true;
  timeline.append(slotTitle('Events'));
  timeline.style.marginTop = '12px';
  meta.className = 'meta';
  status.className = 'meta';
  section.append(graph, timeline, meta, status);

  try {
    const flow = flowTimeline(demoCase.spec, demoCase.events, demoCase.colors);
    const focus = (): FlowFocus => ({ time: timeline.selectedTime, selected: nodeIdAt(flow, timeline.selectedNode) });
    const sync = (): void => {
      const current = focus();
      graph.data = flowGraphData(demoCase.spec, demoCase.events, current);
      status.textContent = [
        current.selected ? `Selected: ${current.selected}` : 'Click a timeline node to highlight it in the graph',
        current.time === null ? 'click the ruler to replay up to a time' : 'replaying up to the pinned time',
      ].join(' · ');
    };

    graph.spec = demoCase.spec;
    timeline.tracks = flow.tracks;
    sync();
    graph.fit();
    timeline.addEventListener('nodeselect', sync);
    timeline.addEventListener('timeselect', sync);
    // Graph labels are the timeline node names, so the same query matches the same events in both
    graph.addEventListener('searchchange', () => {
      timeline.searchQuery = graph.searchQuery;
    });
    meta.textContent = [demoCase.note, `${demoCase.events.length} events, ${flow.tracks.length} tracks`].filter(Boolean).join(' · ');
  } catch (error) {
    meta.textContent = [demoCase.note, `Error: ${(error as Error).message}`].filter(Boolean).join(' · ');
    meta.classList.add('error');
  }
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...demoCases.map(renderCase));
}
