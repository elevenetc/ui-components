import { describe, expect, it } from 'vitest';
import { orderRows } from './order.ts';
import { computeStats } from './stats.ts';
import type { RowSummary } from './summary.ts';

const summary = (start: number, duration: number): RowSummary => ({
  eligible: 1,
  present: 1,
  valid: 1,
  open: 0,
  invalid: 0,
  missing: 0,
  start: computeStats([start]),
  end: computeStats([start + duration]),
  duration: computeStats([duration]),
});

const rows = [
  { index: 0, a: summary(300, 10) },
  { index: 1, a: null },
  { index: 2, a: summary(100, 50) },
  { index: 3, a: summary(100, 20) },
];

describe('orderRows', () => {
  it('orders by A median start, ties by index, unmatched last', () => {
    expect(orderRows(rows, 'start').map((row) => row.index)).toEqual([2, 3, 0, 1]);
  });

  it('orders by A median duration, longest first', () => {
    expect(orderRows(rows, 'duration').map((row) => row.index)).toEqual([2, 3, 0, 1]);
  });
});
