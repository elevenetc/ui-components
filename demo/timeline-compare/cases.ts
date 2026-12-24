import type { CompareMode, CompareRun } from '../../src/components/timeline-compare/index.ts';
import { DELIVERY_SOURCES, deliveryEdgeCases, deliveryOrders, type DeliveryData } from './fixture.ts';

export interface CompareDemoCase {
  title: string;
  /** Short explanation under the title. */
  note?: string;
  data: DeliveryData;
  mode: CompareMode;
  groupA: readonly string[];
  groupB?: readonly string[];
  run?: string;
  zoom?: number;
  /** Sources whose lanes start open. */
  lanes?: readonly string[];
  /** Replaces `data.runs`, e.g. with invalid input. */
  runs?: unknown;
}

const orders = deliveryOrders();
const edge = deliveryEdgeCases();
const ALL_LANES = DELIVERY_SOURCES.map((source) => source.id);
const preset = (data: DeliveryData, id: string): readonly string[] => data.groups.find((group) => group.id === id)!.runIds;

export const compareCases: readonly CompareDemoCase[] = [
  {
    title: 'Food delivery orders',
    note: 'The same events as the Graph + timeline tab, over 200 orders. Each source is one line, like a timeline track: open it (click, Enter or →) for one row per event. Pick a mode, then the orders in the A and B pickers.',
    data: orders,
    mode: 'aggregate',
    groupA: orders.before,
    groupB: orders.after,
    run: orders.outlier,
  },
  {
    title: 'Order #1042 vs Before',
    note: 'The order from the Graph + timeline tab. Cooking took 32:00 against a P50 of 15:00, longer than every order in Before.',
    data: orders,
    mode: 'individual',
    groupA: orders.before,
    run: orders.outlier,
    lanes: ['kitchen'],
  },
  {
    title: 'Before vs After',
    note: 'After adds 3:00 to cooking: food ready, pick-up and the ride all move 3:00 later with the same durations.',
    data: orders,
    mode: 'groups',
    groupA: orders.before,
    groupB: orders.after,
    lanes: ['kitchen', 'courier'],
  },
  {
    title: 'Every event: order #1042 vs Before',
    note: 'All lanes open: the chart scrolls vertically with the ruler, column headers and event names pinned. Zoom with Ctrl/⌘ + wheel or a trackpad pinch at the pointer; labels inside the bars stick to the left edge while a bar is partly scrolled out.',
    data: orders,
    mode: 'individual',
    groupA: orders.before,
    run: orders.outlier,
    lanes: ALL_LANES,
  },
  {
    title: 'Every event: aggregate, zoomed in',
    data: orders,
    mode: 'aggregate',
    groupA: orders.before,
    lanes: ALL_LANES,
    zoom: 4,
  },
  {
    title: 'Overlapping groups',
    data: orders,
    mode: 'groups',
    groupA: orders.before,
    groupB: preset(orders, 'lunch'),
  },
  {
    title: 'Small sample',
    note: '8 orders: P5 and P95 are close to Min and Max.',
    data: orders,
    mode: 'aggregate',
    groupA: preset(orders, 'small'),
  },
  {
    title: 'Edge cases: order #3006 vs all',
    note: 'Menu browsing before the order (negative offsets), a card retried twice (matched by order, #1 and #2), a ride without an end (drawn fading, not compared), card declined only in some orders, a zero-length receipt (no percentage), an invalid handover and an order without an order time.',
    data: edge,
    mode: 'individual',
    groupA: edge.before,
    run: edge.outlier,
    lanes: ALL_LANES,
  },
  {
    title: 'Edge cases: aggregate',
    data: edge,
    mode: 'aggregate',
    groupA: edge.before,
    lanes: ['courier'],
  },
  {
    title: 'Too few orders',
    note: 'Aggregate needs at least 2 orders in A.',
    data: orders,
    mode: 'aggregate',
    groupA: orders.before.slice(0, 1),
  },
  {
    title: 'Invalid data',
    note: 'A span with a string start: the details are in the console.',
    data: orders,
    mode: 'aggregate',
    groupA: orders.before,
    runs: [{ runId: 'bad', anchor: 0, events: [{ spanId: 's', sourceId: 'k', eventKey: 'e', label: 'E', start: '10' }] }] as unknown as CompareRun[],
  },
];
