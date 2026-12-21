import { defineGraphElement } from '../../src/components/graph/index.ts';
import { defineTimelineElement } from '../../src/components/timeline/index.ts';
import { errorMessage } from '../error.ts';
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

  graph.append(slotTitle(demoCase.title));
  // One search and one highlight dropdown for both: the graph's controls drive the timeline, whose own are hidden
  timeline.hideSearch = true;
  timeline.hideHighlight = true;
  timeline.details = true;
  timeline.append(slotTitle('Events'));
  timeline.style.marginTop = '8px'; // same as the timeline's gap to its details panel
  section.append(graph, timeline);

  try {
    const flow = flowTimeline(demoCase.spec, demoCase.events);
    const replay = (): void => {
      graph.data = flowGraphData(demoCase.spec, demoCase.events, timeline.selectedTime);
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
    });
    graph.addEventListener('nodeselect', () => {
      timeline.selectedNode = refOf(flow, graph.selectedNode);
    });
    // Graph labels are the timeline node names, so the same query matches the same events in both
    graph.addEventListener('searchchange', () => {
      timeline.searchQuery = graph.searchQuery;
    });
    graph.addEventListener('highlightchange', () => {
      timeline.highlight = graph.highlight;
    });
  } catch (error) {
    section.append(errorMessage(error));
  }
  return section;
}

export function mount(container: HTMLElement): void {
  container.append(...demoCases.map(renderCase));
}
