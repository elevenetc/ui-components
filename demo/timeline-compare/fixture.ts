import type { CompareGroup, CompareRun, CompareSpan } from '../../src/components/timeline-compare/index.ts';
import { DELIVERY_NODES, deliveryEvents, SHOWN_ORDER, type DeliveryEvent, type DeliveryTimes } from '../shared/delivery.ts';

/** Seconds relative to the order, per spec §6: payment, cooking and the ride ("delivery" in the spec). */
interface Profile {
  count: number;
  payment: number;
  cookingStart: number;
  cooking: number;
  ride: number;
}

export const PROFILES: readonly Profile[] = [
  { count: 10, payment: 30, cookingStart: 180, cooking: 540, ride: 480 },
  { count: 20, payment: 36, cookingStart: 300, cooking: 720, ride: 600 },
  { count: 40, payment: 45, cookingStart: 360, cooking: 900, ride: 660 },
  { count: 20, payment: 54, cookingStart: 420, cooking: 1080, ride: 720 },
  { count: 10, payment: 60, cookingStart: 540, cooking: 1440, ride: 960 },
];

export { DELIVERY_SOURCES } from '../shared/delivery.ts';

const S = 1000;
const WORKFLOW = 'food-delivery';
// 2026-12-01 12:00 UTC; each order is placed a minute after the previous one
const BASE = Date.UTC(2026, 11, 1, 12);

function span(runId: string, sourceId: string, eventKey: string, label: string, anchor: number, start: number, end: number | null): CompareSpan {
  return { spanId: `${runId}-${eventKey}-${start}`, sourceId, eventKey, label, start: anchor + start * S, end: end === null ? null : anchor + end * S };
}

function nodeSpan(runId: string, anchor: number, { node, start, end }: Pick<DeliveryEvent, 'node' | 'start'> & { end: number | null }): CompareSpan {
  const { source, label } = DELIVERY_NODES.get(node)!;
  return span(runId, source, node, label, anchor, start, end);
}

/** One order: the shared food-delivery events, timed by `times`. */
export function deliveryOrder(runId: string, label: string, anchor: number, times: DeliveryTimes): CompareRun {
  return { runId, label, workflowId: WORKFLOW, anchor, events: deliveryEvents(times).map((event) => nodeSpan(runId, anchor, event)) };
}

// Profiles are interleaved (a fixed permutation), so neighbouring orders in the pickers differ. Every sixth order with
// time to spare has its first card declined
function cohort(prefix: string, firstNumber: number, firstAnchor: number, extraCooking: number): CompareRun[] {
  const profiles = PROFILES.flatMap((profile) => Array.from({ length: profile.count }, () => profile));
  return profiles.map((_, index) => {
    const profile = profiles[(index * 37) % profiles.length]!;
    const number = firstNumber + index;
    return deliveryOrder(`${prefix}-${number}`, `Order #${number}`, firstAnchor + index * 60 * S, {
      payment: profile.payment,
      retry: index % 6 === 0 && profile.cookingStart >= 300,
      cookingStart: profile.cookingStart,
      cooking: profile.cooking + extraCooking,
      ride: profile.ride,
    });
  });
}

export interface DeliveryData {
  runs: readonly CompareRun[];
  groups: readonly CompareGroup[];
  before: readonly string[];
  after: readonly string[];
  /** The order shown in the graph and timeline tabs, outside both groups. */
  outlier: string;
}

/** Spec §6: groups Before and After (+3 min cooking) with 100 orders each, plus the shown order #1042 outside both. */
export function deliveryOrders(): DeliveryData {
  const before = cohort('A', 1101, BASE, 0);
  const after = cohort('B', 1201, BASE + 7 * 86_400 * S, 180);
  const outlier = deliveryOrder(`X-${SHOWN_ORDER.id}`, `Order #${SHOWN_ORDER.id}`, BASE - 86_400 * S, SHOWN_ORDER.times);
  const ids = (runs: readonly CompareRun[]): string[] => runs.map((run) => run.runId);
  return {
    runs: [...before, ...after, outlier],
    before: ids(before),
    after: ids(after),
    outlier: outlier.runId,
    groups: [
      { id: 'before', label: 'Before', runIds: ids(before) },
      { id: 'after', label: 'After', runIds: ids(after) },
      // Overlaps both cohorts: shows the overlap warning when compared with either
      { id: 'lunch', label: 'Lunch rush', runIds: [...ids(before.slice(0, 30)), ...ids(after.slice(0, 30))] },
      { id: 'small', label: 'Small sample', runIds: ids(before.slice(0, 8)) },
    ],
  };
}

/**
 * Edge cases in one data set: menu browsing before the order (negative offsets), a card retried twice (matched by
 * order, #1 and #2), a ride without an end, a zero-length receipt (zero median), an invalid handover (end before
 * start) and an order without an order time.
 */
export function deliveryEdgeCases(): DeliveryData {
  const runs: CompareRun[] = Array.from({ length: 24 }, (_, index) => {
    const runId = `E-${3001 + index}`;
    const anchor = BASE + 30 * 86_400 * S + index * 60 * S;
    const retried = index % 4 === 0;
    const events: CompareSpan[] = deliveryEvents({
      payment: 40 + (index % 4) * 5,
      retry: retried,
      cookingStart: 300 + (index % 5) * 30,
      cooking: 600 + (index % 7) * 60,
      ride: 540 + (index % 6) * 45,
    }).flatMap((event): CompareSpan[] => {
      if (index === 5 && event.node === 'handed_over') return [];
      if (index === 5 && event.node === 'on_the_way') return [nodeSpan(runId, anchor, { ...event, end: null })];
      if (index === 7 && event.node === 'handed_over') return [nodeSpan(runId, anchor, { ...event, end: event.start - 60 })];
      // A second retry right after the first: two rows, never one long span
      if (retried && event.node === 'card_retried') {
        return [nodeSpan(runId, anchor, event), nodeSpan(runId, anchor, { ...event, start: event.end + 5, end: event.end + 20 })];
      }
      return [nodeSpan(runId, anchor, event)];
    });
    events.push(
      span(runId, 'app', 'menu_browsed', 'menu browsed', anchor, -240 + (index % 3) * 40, -10),
      span(runId, 'app', 'receipt_sent', 'receipt sent', anchor, 30, 30),
    );
    return { runId, label: `Order #${3001 + index}`, workflowId: WORKFLOW, anchor, events };
  });
  runs.push({
    runId: 'E-no-anchor',
    label: 'Order #3999 (no order time)',
    workflowId: WORKFLOW,
    anchor: null,
    events: [nodeSpan('E-no-anchor', 0, { node: 'payment_requested', start: 60, end: 90 })],
  });
  const ids = runs.map((run) => run.runId);
  return {
    runs,
    before: ids,
    after: ids.slice(12),
    outlier: 'E-3006',
    groups: [
      { id: 'all', label: 'All edge orders', runIds: ids },
      { id: 'late', label: 'Late half', runIds: ids.slice(12) },
      { id: 'few', label: 'Few orders', runIds: ids.slice(0, 5) },
    ],
  };
}
