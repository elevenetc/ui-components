import { defineGraphElement } from '../../src/components/graph/index.ts';
import { defineTimelineElement } from '../../src/components/timeline/index.ts';
import { demoCases, type DemoCase } from './cases.ts';
import { flowGraphData, flowTimeline, nodeIdAt, refOf } from './flow.ts';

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
  // One search and one highlight dropdown for both: the graph's controls drive the timeline, whose own are hidden
  timeline.hideSearch = true;
  timeline.hideHighlight = true;
  timeline.details = true;
  timeline.append(slotTitle('Events'));
  timeline.style.marginTop = '8px'; // same as the timeline's gap to its details panel
  meta.className = 'meta';
  status.className = 'meta';
  section.append(graph, timeline, meta, status);

  try {
    const flow = flowTimeline(demoCase.spec, demoCase.events);
    const showStatus = (): void => {
      status.textContent = [
        graph.selectedNode ? `Selected: ${graph.selectedNode}` : 'Click a node in either view to select it in both',
        timeline.selectedTime === null ? 'click the ruler to replay up to a time' : 'replaying up to the pinned time',
      ].join(' · ');
    };
    const replay = (): void => {
      graph.data = flowGraphData(demoCase.spec, demoCase.events, timeline.selectedTime);
      showStatus();
    };

    graph.spec = demoCase.spec;
    timeline.tracks = flow.tracks;
    replay();
    graph.fit();
    timeline.addEventListener('timeselect', replay);
    // Selection both ways. The events fire only on user action, so setting the other side doesn't echo back.
    // A graph node without an event (the path not taken) clears the timeline selection.
    timeline.addEventListener('nodeselect', () => {
      graph.selectedNode = nodeIdAt(flow, timeline.selectedNode);
      showStatus();
    });
    graph.addEventListener('nodeselect', () => {
      timeline.selectedNode = refOf(flow, graph.selectedNode);
      showStatus();
    });
    // Graph labels are the timeline node names, so the same query matches the same events in both
    graph.addEventListener('searchchange', () => {
      timeline.searchQuery = graph.searchQuery;
    });
    graph.addEventListener('highlightchange', () => {
      timeline.highlight = graph.highlight;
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
