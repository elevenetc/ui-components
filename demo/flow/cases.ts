import type { GraphSpec } from '../../src/components/graph/index.ts';
import { deliveryEvents, deliverySpec, SHOWN_ORDER } from '../shared/delivery.ts';
import type { FlowEvent } from './flow.ts';

export interface DemoCase {
  title: string;
  spec: GraphSpec;
  events: FlowEvent[];
}

export const demoCases: DemoCase[] = [
  {
    title: `Food delivery: order #${SHOWN_ORDER.id}`,
    // The graph is the flow of event types; the timeline shows when each event happened, one track per group. Click a
    // node in either view to select it in both, pin the ruler to replay the flow up to that time. The search and the
    // Highlight dropdown at the top drive both views; the heat-map colours by event duration. The comparison tab shows
    // the same order against the usual ones.
    spec: deliverySpec,
    events: deliveryEvents(SHOWN_ORDER.times, SHOWN_ORDER.metadata),
  },
];
