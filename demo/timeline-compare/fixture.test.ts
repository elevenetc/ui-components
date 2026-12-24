import { describe, expect, it } from 'vitest';
// Pure modules only: the package index also defines the custom element, which needs a DOM
import { composeCompare, type CompareOptions, type RowLayout } from '../../src/components/timeline-compare/compare.ts';
import { matchRuns } from '../../src/components/timeline-compare/matching.ts';
import { normalizeRuns } from '../../src/components/timeline-compare/model.ts';
import { DEFAULT_SELECTION, swapGroups, type CompareSelection } from '../../src/components/timeline-compare/selection.ts';
import { DELIVERY_SOURCES, deliveryEdgeCases, deliveryOrders } from './fixture.ts';

// Spec §7 acceptance table, on the spec §6 fixture
const data = deliveryOrders();
const matched = matchRuns(normalizeRuns(data.runs).runs);
const options: CompareOptions = {
  order: 'start',
  unitSeconds: 0.001,
  noun: 'order',
  groups: data.groups,
  sources: DELIVERY_SOURCES,
};
const compose = (selection: Partial<CompareSelection>, overrides: Partial<CompareOptions> = {}) =>
  composeCompare(matched, { ...DEFAULT_SELECTION, groupA: data.before, ...selection }, { ...options, ...overrides });
const row = (rows: readonly RowLayout[], label: string): RowLayout => rows.find((r) => r.label === label)!;
const seconds = (ms: number | undefined): number => (ms ?? Number.NaN) / 1000;

describe('Aggregate A, Cooking', () => {
  const layout = compose({});
  const cooking = row(layout.rows, 'cooking');

  it('has the expected median interval and duration statistics', () => {
    expect(seconds(cooking.a?.start?.p50)).toBeCloseTo(360);
    expect(seconds(cooking.a?.end?.p50)).toBeCloseTo(1260);
    expect(cooking.cells.map((cell) => cell.text)).toEqual(['9:00', '9:00', '15:00', '24:00', '24:00', '15:18']);
  });

  it('has the expected start and end whiskers', () => {
    expect([seconds(cooking.a?.start?.p05), seconds(cooking.a?.start?.p95)]).toEqual([180, 540]);
    expect([seconds(cooking.a?.end?.p05), seconds(cooking.a?.end?.p95)]).toEqual([720, 1980]);
  });

  it('orders lanes and their events by median start and fits 0 to just after the last end (50:30)', () => {
    expect(layout.lanes.map((lane) => lane.total.label)).toEqual(['App: checkout', 'Payments', 'Restaurant: kitchen', 'Courier']);
    expect(layout.lanes[2]!.rows.map((r) => r.label)).toEqual(['order accepted', 'cooking', 'food ready']);
    expect(layout.domain).toEqual({ min: 0, max: 50.5 * 60_000 * 1.02 });
  });
});

describe('Lanes', () => {
  it('sum the events of a source per order, like the timeline track total', () => {
    const kitchen = compose({}).lanes.find((lane) => lane.sourceId === 'kitchen')!;
    const cooking = row(kitchen.rows, 'cooking');
    expect(kitchen.total.a!.duration!.p50).toBeGreaterThan(cooking.a!.duration!.p50);
    expect(kitchen.total.a!.start!.p50).toBe(row(kitchen.rows, 'order accepted').a!.start!.p50);
  });

  it('keep an optional event as its own row: card declined only in some orders', () => {
    const payments = compose({ mode: 'individual', run: data.outlier }).lanes.find((lane) => lane.sourceId === 'payments')!;
    expect(row(payments.rows, 'card declined').a!.present).toBeLessThan(100);
  });
});

describe('Individual #1042 vs A', () => {
  it('counts extra steps in full, so the events explain the payments total', () => {
    const payments = compose({ mode: 'individual', run: data.outlier }).lanes.find((lane) => lane.sourceId === 'payments')!;
    const cells = (label: string) => row(payments.rows, label).cells.map((cell) => cell.text);
    expect(payments.total.cells.map((cell) => cell.text)).toEqual(['1:33', '1:00', '+55%']);
    expect(cells('payment requested')).toEqual(['0:48', '0:45', '+7%']);
    expect(cells('card declined')).toEqual(['0:10', 'none', '+0:10']);
    expect(cells('card retried')).toEqual(['0:20', 'none', '+0:20']);
    expect(cells('charge captured')).toEqual(['0:15', '0:15', 'same']);
  });

  it('shows a usual step this order skipped as time saved', () => {
    const plain = data.before.find((id) => !matched.observations.get(id)!.has(JSON.stringify(['payments', 'card_declined', '#1'])))!;
    const withRetry = data.before.find((id) => matched.observations.get(id)!.has(JSON.stringify(['payments', 'card_declined', '#1'])))!;
    const layout = compose({ mode: 'individual', groupA: data.before.filter((id) => id !== plain).slice(0, 1).concat(withRetry), run: plain });
    expect(row(layout.rows, 'card declined').cells.map((cell) => cell.text)).toEqual(['Absent', '0:10', '\u22120:10']);
  });

  const layout = compose({ mode: 'individual', run: data.outlier });

  it('colours events longer than P50 red', () => {
    const cooking = row(layout.rows, 'cooking');
    expect(cooking.cells.map((cell) => cell.text)).toEqual(['32:00', '15:00', '+113%']);
    expect(cooking.alert).toBe(true);
    expect(row(layout.rows, 'payment requested').cells[2]!.text).toBe('+7%');
    expect(row(layout.rows, 'payment requested').alert).toBe(true);
    expect(row(layout.rows, 'on the way').cells[2]!.text).toBe('+9%');
    expect(row(layout.rows, 'on the way').alert).toBe(true);
    expect(row(layout.rows, 'order accepted').fast).toBe(true);
  });
});

describe('Group B vs A', () => {
  const layout = compose({ mode: 'groups', groupB: data.after });

  it('shows the cooking change and the shifted delivery', () => {
    expect(row(layout.rows, 'cooking').cells.map((cell) => cell.text)).toEqual(['15:00', '18:00', '+3:00']);
    const delivery = row(layout.rows, 'on the way');
    expect(delivery.cells.map((cell) => cell.text)).toEqual(['11:00', '11:00', '0:00']);
    expect(seconds(delivery.b!.start!.p50) - seconds(delivery.a!.start!.p50)).toBeCloseTo(180);
    expect(seconds(delivery.b!.end!.p50) - seconds(delivery.a!.end!.p50)).toBeCloseTo(180);
    expect(row(layout.rows, 'payment requested').cells.map((cell) => cell.text)).toEqual(['0:45', '0:45', '0:00']);
  });

  it('reverses the change when swapped, keeping the rows', () => {
    const swapped = composeCompare(matched, swapGroups({ ...DEFAULT_SELECTION, mode: 'groups', groupA: data.before, groupB: data.after }), options);
    expect(row(swapped.rows, 'cooking').cells[2]!.text).toBe('\u22123:00');
    expect(swapped.rows.map((r) => r.key)).toEqual(layout.rows.map((r) => r.key));
  });

  it('warns about no overlap only when groups share orders', () => {
    expect(layout.warnings.some((w) => w.includes('overlap'))).toBe(false);
    const lunch = data.groups.find((g) => g.id === 'lunch')!.runIds;
    expect(compose({ mode: 'groups', groupB: lunch }).warnings).toContain('Groups overlap: 30 orders are in both A and B');
  });
});

describe('Select a member of A', () => {
  it('drops it from the baseline', () => {
    expect(compose({}).a?.runIds).toHaveLength(100);
    const layout = compose({ mode: 'individual', run: data.before[0]! });
    expect(layout.a?.runIds).toHaveLength(99);
    expect(layout.a?.excludesRun).toBe(true);
  });
});

describe('Edge cases fixture', () => {
  const edge = deliveryEdgeCases();
  const edgeMatched = matchRuns(normalizeRuns(edge.runs).runs);
  const layout = composeCompare(edgeMatched, { ...DEFAULT_SELECTION, mode: 'individual', groupA: edge.before, run: edge.outlier }, {
    ...options,
    groups: edge.groups,
  });

  it('shows a negative offset, retries, an open span and an excluded run', () => {
    expect(row(layout.rows, 'menu browsed').a!.start!.p50).toBeLessThan(0);
    expect(layout.rows.some((r) => r.label === 'card retried #2')).toBe(true);
    expect(row(layout.rows, 'on the way').actual?.kind).toBe('open');
    expect(layout.warnings.some((w) => w.includes('no anchor'))).toBe(true);
    expect(layout.warnings.some((w) => w.includes('matched by order'))).toBe(true);
  });

  it('shows no infinite percentage for a zero median', () => {
    expect(row(layout.rows, 'receipt sent').cells[2]!.text).toBe('same');
  });

  it('counts the invalid span without a sample', () => {
    const handover = row(layout.rows, 'handed over');
    expect(handover.a).toMatchObject({ invalid: 1, valid: 22 });
    expect(handover.a?.duration?.n).toBe(22);
  });
});
