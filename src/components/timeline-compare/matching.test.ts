import { describe, expect, it } from 'vitest';
import { laneKey, laneObservation, matchRuns, observe } from './matching.ts';
import type { CompareRun, CompareSpan } from './model.ts';

const span = (spanId: string, start: number, end: number | null | undefined, extra: Partial<CompareSpan> = {}): CompareSpan => ({
  spanId,
  sourceId: 'kitchen',
  eventKey: 'cooking',
  label: 'Cooking',
  start,
  end,
  ...extra,
});

const run = (runId: string, events: CompareSpan[], anchor: number | null = 0): CompareRun => ({ runId, anchor, events });

describe('observe', () => {
  it('derives offsets from the anchor', () => {
    expect(observe({ start: 160, end: 250 }, 100)).toEqual({ kind: 'valid', start: 60, end: 150, duration: 90 });
  });

  it('keeps negative offsets and zero durations', () => {
    expect(observe({ start: 90, end: 90 }, 100)).toEqual({ kind: 'valid', start: -10, end: -10, duration: 0 });
  });

  it('marks open, non-finite and reversed spans', () => {
    expect(observe({ start: 5, end: null }, 0)).toEqual({ kind: 'open', start: 5 });
    expect(observe({ start: Number.NaN, end: 1 }, 0).kind).toBe('invalid');
    expect(observe({ start: 1, end: Number.POSITIVE_INFINITY }, 0).kind).toBe('invalid');
    expect(observe({ start: 10, end: 5 }, 0)).toEqual({ kind: 'invalid', reason: 'end before start' });
  });
});

describe('matchRuns', () => {
  it('matches events by source, key and occurrence across runs', () => {
    const matched = matchRuns([run('r1', [span('a', 10, 20)]), run('r2', [span('b', 30, 50)])]);
    expect(matched.rows).toHaveLength(1);
    const key = matched.rows[0]!.key;
    expect(matched.observations.get('r2')?.get(key)).toMatchObject({ duration: 20 });
  });

  it('numbers retries by start then span ID and keeps them separate', () => {
    const matched = matchRuns([run('r1', [span('late', 100, 200), span('early', 0, 50)]), run('r2', [span('only', 5, 10)])]);
    expect(matched.rows.map((row) => row.label)).toEqual(['Cooking #1', 'Cooking #2']);
    expect(matched.ordinalMatching).toBe(true);
    const [first, second] = matched.rows;
    expect(matched.observations.get('r1')?.get(first!.key)).toMatchObject({ start: 0, end: 50 });
    expect(matched.observations.get('r1')?.get(second!.key)).toMatchObject({ start: 100, end: 200 });
    expect(matched.observations.get('r2')?.has(second!.key)).toBe(false);
  });

  it('numbers incomplete attempts too, so they still take their slot', () => {
    const matched = matchRuns([run('r1', [span('a', 0, null), span('b', 10, 20)])]);
    const [first, second] = matched.rows;
    expect(matched.observations.get('r1')?.get(first!.key)?.kind).toBe('open');
    expect(matched.observations.get('r1')?.get(second!.key)?.kind).toBe('valid');
  });

  it('prefers occurrence keys over order', () => {
    const matched = matchRuns([
      run('r1', [span('a', 0, 10, { occurrenceKey: 'retry' }), span('b', 20, 30, { occurrenceKey: 'first' })]),
      run('r2', [span('c', 0, 5, { occurrenceKey: 'first' })]),
    ]);
    expect(matched.ordinalMatching).toBe(false);
    const first = matched.rows.find((row) => row.label === 'Cooking · first')!;
    expect(matched.observations.get('r2')?.get(first.key)).toMatchObject({ duration: 5 });
  });

  it('leaves labels plain when the event never repeats', () => {
    expect(matchRuns([run('r1', [span('a', 0, 1)])]).rows[0]!.label).toBe('Cooking');
  });

  it('excludes runs without an anchor but keeps their rows', () => {
    const matched = matchRuns([run('r1', [span('a', 0, 1)], null)]);
    expect(matched.noAnchor.has('r1')).toBe(true);
    expect(matched.observations.get('r1')?.size).toBe(0);
  });
});

describe('lanes', () => {
  it('group rows by source and sum the durations per run', () => {
    const matched = matchRuns([
      run('r1', [span('a', 10, 20), span('b', 30, 50, { eventKey: 'packing', label: 'Packing' }), span('c', 0, 5, { sourceId: 'app', eventKey: 'order' })]),
    ]);
    expect(matched.lanes.map((lane) => [lane.sourceId, lane.rowKeys.length])).toEqual([['kitchen', 2], ['app', 1]]);
    expect(matched.observations.get('r1')?.get(laneKey('kitchen'))).toEqual({ kind: 'valid', start: 10, end: 50, duration: 30 });
  });

  it('have no end with an event without an end, and are invalid without a complete event', () => {
    expect(laneObservation([{ kind: 'valid', start: 5, end: 9, duration: 4 }, { kind: 'open', start: 2 }])).toEqual({ kind: 'open', start: 2 });
    expect(laneObservation([{ kind: 'invalid', reason: 'x' }])?.kind).toBe('invalid');
    expect(laneObservation([])).toBeUndefined();
  });
});
