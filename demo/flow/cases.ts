import type { GraphBadge, GraphSpec } from '../../src/components/graph/index.ts';
import type { FlowEvent } from './flow.ts';

export interface DemoCase {
  title: string;
  note?: string;
  spec: GraphSpec;
  events: FlowEvent[];
  /** Track colour per graph group id; matches the group's badge colour. */
  colors: Record<string, string>;
}

const COLORS = {
  app: '#5cb85c',
  payments: '#5b8def',
  kitchen: '#e8890c',
  courier: '#8a6cf0',
};

const badge = (text: string, color: string): GraphBadge => ({ text, color });
const APP = badge('A', COLORS.app);
const PAY = badge('P', COLORS.payments);
const KITCHEN = badge('K', COLORS.kitchen);
const COURIER = badge('C', COLORS.courier);

// Food delivery: the first card is declined and retried, courier and kitchen run in parallel,
// and the "left at door" alternative is never taken, so it stays dimmed
const deliverySpec: GraphSpec = {
  groups: [
    {
      id: 'app',
      title: 'App: checkout',
      col: 0,
      row: 0,
      nodes: [
        { id: 'order_placed', label: 'order placed', badge: APP },
        { id: 'cart_validated', label: 'cart validated', badge: APP },
      ],
    },
    {
      id: 'payments',
      title: 'Payments',
      col: 1,
      row: 1,
      nodes: [
        { id: 'payment_requested', label: 'payment requested', badge: PAY },
        { id: 'card_declined', label: 'card declined', badge: PAY },
        { id: 'card_retried', label: 'card retried', badge: PAY },
        { id: 'charge_captured', label: 'charge captured', badge: PAY },
      ],
    },
    {
      id: 'kitchen',
      title: 'Restaurant: kitchen',
      col: 2,
      row: 0,
      nodes: [
        { id: 'order_accepted', label: 'order accepted', badge: KITCHEN },
        { id: 'cooking', badge: KITCHEN },
        { id: 'food_ready', label: 'food ready', badge: KITCHEN },
      ],
    },
    {
      id: 'courier',
      title: 'Courier',
      col: 3,
      row: 1,
      nodes: [
        { id: 'courier_assigned', label: 'courier assigned', badge: COURIER },
        { id: 'at_restaurant', label: 'at restaurant', badge: COURIER },
        { id: 'picked_up', label: 'picked up', badge: COURIER },
        { id: 'handed_over', label: 'handed over', badge: COURIER },
        { id: 'left_at_door', label: 'left at door', badge: COURIER, col: 1, row: 3 },
      ],
    },
  ],
  edges: [
    { from: 'order_placed', to: 'cart_validated' },
    { from: 'cart_validated', to: 'payment_requested' },
    { from: 'payment_requested', to: 'card_declined' },
    { from: 'card_declined', to: 'card_retried' },
    { from: 'card_retried', to: 'charge_captured' },
    { from: 'charge_captured', to: 'order_accepted' },
    { from: 'order_accepted', to: 'cooking' },
    { from: 'cooking', to: 'food_ready' },
    { from: 'order_accepted', to: 'courier_assigned' },
    { from: 'courier_assigned', to: 'at_restaurant' },
    { from: 'at_restaurant', to: 'picked_up' },
    { from: 'food_ready', to: 'picked_up' },
    { from: 'picked_up', to: 'handed_over' },
    { from: 'picked_up', to: 'left_at_door', style: 'dashed' },
  ],
};

// Seconds since the order was placed
const deliveryRun: FlowEvent[] = [
  { node: 'order_placed', start: 0, end: 20, metadata: { order: '#48213', items: '3', total: '€34.60' } },
  { node: 'cart_validated', start: 20, end: 35 },
  { node: 'payment_requested', start: 35, end: 60, metadata: { method: 'card •••• 4242' } },
  { node: 'card_declined', start: 60, end: 75, error: true, metadata: { reason: 'insufficient_funds' } },
  { node: 'card_retried', start: 140, end: 170, metadata: { method: 'card •••• 1881' } },
  { node: 'charge_captured', start: 170, end: 190 },
  { node: 'order_accepted', start: 220, end: 300, metadata: { restaurant: 'Noodle Bar', eta: '25 min' } },
  { node: 'courier_assigned', start: 300, end: 480, metadata: { courier: 'bike #17', distance: '1.4 km' } },
  { node: 'cooking', start: 300, end: 1260 },
  { node: 'at_restaurant', start: 900, end: 1260 },
  { node: 'food_ready', start: 1260, end: 1290 },
  { node: 'picked_up', start: 1290, end: 1350 },
  { node: 'handed_over', start: 2340, end: 2400, metadata: { rating: '5' } },
];

export const demoCases: DemoCase[] = [
  {
    title: 'Food delivery: one order',
    note:
      'The graph is the flow of event types; the timeline shows when each event happened, one track per group. ' +
      'Click a timeline node to highlight it in the graph, pin the ruler to replay the flow up to that time, ' +
      'type in the graph search to filter both.',
    spec: deliverySpec,
    events: deliveryRun,
    colors: COLORS,
  },
];
