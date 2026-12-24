import type { GraphSpec } from '../../src/components/graph/model.ts';

/**
 * The food-delivery example shared by the demo tabs: one order in the graph and the timeline, many orders in the
 * comparison. Graph groups are the event sources (timeline tracks, comparison lanes), graph nodes the event types.
 */

export const DELIVERY_COLORS = {
  app: '#5cb85c',
  payments: '#5b8def',
  kitchen: '#e8890c',
  courier: '#8a6cf0',
} as const;

// The first card is declined and retried, courier and kitchen run in parallel, and "left at door" is the path not
// taken in the shown order
export const deliverySpec: GraphSpec = {
  groups: [
    {
      id: 'app',
      color: DELIVERY_COLORS.app,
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
      color: DELIVERY_COLORS.payments,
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
      color: DELIVERY_COLORS.kitchen,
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
      color: DELIVERY_COLORS.courier,
      title: 'Courier',
      col: 3,
      row: 1,
      nodes: [
        { id: 'courier_assigned', label: 'courier assigned' },
        { id: 'at_restaurant', label: 'at restaurant' },
        { id: 'picked_up', label: 'picked up' },
        { id: 'on_the_way', label: 'on the way' },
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
    { from: 'picked_up', to: 'on_the_way' },
    { from: 'on_the_way', to: 'handed_over' },
    { from: 'on_the_way', to: 'left_at_door', style: 'dashed' },
  ],
};

export interface DeliveryNode {
  id: string;
  label: string;
  /** Graph group: the event source. */
  source: string;
}

export const DELIVERY_NODES: ReadonlyMap<string, DeliveryNode> = new Map(
  deliverySpec.groups.flatMap((group) =>
    group.nodes.map((node): [string, DeliveryNode] => {
      const id = typeof node === 'string' ? node : node.id;
      const label = typeof node === 'string' ? node : (node.label ?? node.id);
      return [id, { id, label, source: group.id }];
    }),
  ),
);

export const DELIVERY_SOURCES: readonly { id: string; label: string; color: string }[] = deliverySpec.groups.map((group) => ({
  id: group.id,
  label: group.title ?? group.id,
  color: group.color ?? DELIVERY_COLORS.app,
}));

/** One event of an order, in seconds since the order was placed. */
export interface DeliveryEvent {
  node: string;
  start: number;
  end: number;
  metadata?: Record<string, string>;
}

/** What varies between orders, in seconds. */
export interface DeliveryTimes {
  /** Card payment, from 60 s after the order. */
  payment: number;
  /** The first card is declined and another one is charged. */
  retry?: boolean;
  cookingStart: number;
  cooking: number;
  /** The ride, from 60 s after cooking ends. */
  ride: number;
}

/**
 * Events of one order. Payment, cooking and the ride follow the given times; the steps around them are fixed: the
 * courier is assigned when cooking starts, waits at the restaurant for the food and picks it up 30 s after it is ready.
 */
export function deliveryEvents(times: DeliveryTimes, metadata: Readonly<Record<string, Record<string, string>>> = {}): DeliveryEvent[] {
  const events: DeliveryEvent[] = [];
  const add = (node: string, start: number, end: number): number => {
    const extra = metadata[node];
    events.push({ node, start, end, ...(extra && { metadata: extra }) });
    return end;
  };
  add('order_placed', 0, 20);
  add('cart_validated', 20, 35);
  let paid = add('payment_requested', 60, 60 + times.payment);
  if (times.retry) {
    add('card_declined', paid, paid + 10);
    paid = add('card_retried', paid + 25, paid + 45);
  }
  const captured = add('charge_captured', paid, paid + 15);
  add('order_accepted', captured + 10, times.cookingStart);
  const cooked = add('cooking', times.cookingStart, times.cookingStart + times.cooking);
  const ready = add('food_ready', cooked, cooked + 30);
  const assigned = add('courier_assigned', times.cookingStart, times.cookingStart + 120);
  add('at_restaurant', Math.max(assigned, cooked - 300), ready);
  const pickedUp = add('picked_up', ready, cooked + 60);
  const delivered = add('on_the_way', pickedUp, pickedUp + times.ride);
  add('handed_over', delivered, delivered + 30);
  return events.sort((a, b) => a.start - b.start);
}

/** The order shown in the graph and the timeline; the comparison flags its long cooking against the usual orders. */
export const SHOWN_ORDER = {
  id: '1042',
  times: { payment: 48, retry: true, cookingStart: 360, cooking: 1920, ride: 720 },
  metadata: {
    order_placed: { order: '#1042', items: '3', total: '€34.60' },
    payment_requested: { method: 'card •••• 4242' },
    card_declined: { reason: 'insufficient_funds' },
    card_retried: { method: 'card •••• 1881' },
    order_accepted: { restaurant: 'Noodle Bar', eta: '25 min' },
    courier_assigned: { courier: 'bike #17', distance: '1.4 km' },
    handed_over: { rating: '5' },
  },
} as const satisfies { id: string; times: DeliveryTimes; metadata: Record<string, Record<string, string>> };
