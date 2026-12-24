import { describe, expect, it } from 'vitest';
import { computeStats, quantile } from './stats.ts';

describe('quantile', () => {
  it('interpolates linearly (Type 7)', () => {
    expect(quantile([0, 10, 20], 0.05)).toBeCloseTo(1);
    expect(quantile([0, 10, 20], 0.5)).toBe(10);
    expect(quantile([0, 10, 20], 0.95)).toBeCloseTo(19);
  });

  it('returns null for an empty series', () => {
    expect(quantile([], 0.5)).toBeNull();
  });

  it('gives equal quantiles for a single sample', () => {
    expect(quantile([7], 0.01)).toBe(7);
    expect(quantile([7], 0.99)).toBe(7);
  });
});

describe('computeStats', () => {
  it('returns null for no values', () => {
    expect(computeStats([])).toBeNull();
  });

  it('sorts its input and computes all fields', () => {
    const stats = computeStats([20, 0, 10])!;
    expect(stats).toMatchObject({ n: 3, min: 0, p50: 10, max: 20 });
    expect(stats.p05).toBeCloseTo(1);
    expect(stats.p95).toBeCloseTo(19);
  });

  it('keeps negative values and zero', () => {
    expect(computeStats([-5, 0])).toMatchObject({ min: -5, max: 0, p50: -2.5 });
  });
});
