import { describe, expect, it } from 'vitest';
import { fitDomain, ticksBetween } from './scale.ts';

describe('fitDomain', () => {
  it('includes zero and ends just after the last mark, not at the next round step', () => {
    // 0..50 min in ms, padded by 2%
    expect(fitDomain([60_000, 3_000_000], 0.001)).toEqual({ min: 0, max: 3_060_000 });
  });

  it('keeps negative offsets', () => {
    const { min, max } = fitDomain([-120, 600], 1);
    expect(min).toBeLessThan(-120);
    expect(max).toBeGreaterThan(600);
  });

  it('falls back to a nonzero span for coincident times', () => {
    expect(fitDomain([0, 0], 1).max).toBeGreaterThan(0);
    expect(fitDomain([], 0.001).max).toBeGreaterThan(0);
  });
});

describe('ticksBetween', () => {
  it('lists multiples of the step', () => {
    expect(ticksBetween(-5, 12, 5)).toEqual([-5, 0, 5, 10]);
  });

  it('is empty for a non-positive step', () => {
    expect(ticksBetween(0, 10, 0)).toEqual([]);
  });
});
