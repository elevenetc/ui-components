import type { GraphSpec } from '../../src/components/graph/index.ts';
import type { FlowEvent } from './flow.ts';

export interface DemoCase {
  title: string;
  note?: string;
  spec: GraphSpec;
  events: FlowEvent[];
}

const COLORS = {
  app: '#5cb85c',
  payments: '#5b8def',
  kitchen: '#e8890c',
  courier: '#8a6cf0',
};


// Food delivery: the first card is declined and retried, courier and kitchen run in parallel,
// and the "left at door" alternative is never taken, so it stays dimmed
const deliverySpec: GraphSpec = {
  groups: [
    {
      id: 'app',
      color: COLORS.app,
      title: 'App: checkout',
      col: 0,
      row: 0,
      nodes: [
        { id: 'order_placed', label: 'order placed' },
        { id: 'cart_validated', label: 'cart validated' },
      ],
    },
    {
      id: 'payments',
      color: COLORS.payments,
      title: 'Payments',
      col: 1,
      row: 1,
      nodes: [
        { id: 'payment_requested', label: 'payment requested' },
        { id: 'card_declined', label: 'card declined' },
        { id: 'card_retried', label: 'card retried' },
        { id: 'charge_captured', label: 'charge captured' },
      ],
    },
    {
      id: 'kitchen',
      color: COLORS.kitchen,
      title: 'Restaurant: kitchen',
      col: 2,
      row: 0,
      nodes: [
        { id: 'order_accepted', label: 'order accepted' },
        { id: 'cooking' },
        { id: 'food_ready', label: 'food ready' },
      ],
    },
    {
      id: 'courier',
      color: COLORS.courier,
      title: 'Courier',
      col: 3,
      row: 1,
      nodes: [
        { id: 'courier_assigned', label: 'courier assigned' },
        { id: 'at_restaurant', label: 'at restaurant' },
        { id: 'picked_up', label: 'picked up' },
        { id: 'handed_over', label: 'handed over' },
        { id: 'left_at_door', label: 'left at door', col: 1, row: 3 },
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
  { node: 'card_declined', start: 60, end: 75, metadata: { reason: 'insufficient_funds' } },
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
      'Click a node in either view to select it in both, pin the ruler to replay the flow up to that time. ' +
      'The search and the Highlight dropdown at the top drive both views; the heat-map colours by event duration.',
    spec: deliverySpec,
    events: deliveryRun,
  },
];
