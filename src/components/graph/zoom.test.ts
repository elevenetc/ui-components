import { describe, expect, it } from 'vitest';
import { fitZoom, MIN_ZOOM, wheelZoomFactor } from './zoom.ts';

describe('fitZoom', () => {
  it('shrinks to the tighter axis', () => {
    expect(fitZoom({ width: 500, height: 1000 }, { width: 1000, height: 1000 })).toBe(0.5);
    expect(fitZoom({ width: 1000, height: 250 }, { width: 1000, height: 1000 })).toBe(0.25);
  });

  it('never enlarges past 1 or shrinks below the minimum', () => {
    expect(fitZoom({ width: 5000, height: 5000 }, { width: 100, height: 100 })).toBe(1);
    expect(fitZoom({ width: 1, height: 1 }, { width: 100_000, height: 100 })).toBe(MIN_ZOOM);
  });

  it('falls back to 1 for empty content', () => {
    expect(fitZoom({ width: 100, height: 100 }, { width: 0, height: 0 })).toBe(1);
  });
});

describe('wheelZoomFactor', () => {
  it('zooms in on scroll up and out on scroll down, symmetrically', () => {
    const up = wheelZoomFactor({ deltaY: -100, deltaMode: 0 });
    const down = wheelZoomFactor({ deltaY: 100, deltaMode: 0 });
    expect(up).toBeGreaterThan(1);
    expect(up * down).toBeCloseTo(1);
  });

  it('converts line deltas to px', () => {
    expect(wheelZoomFactor({ deltaY: 1, deltaMode: 1 })).toBeCloseTo(wheelZoomFactor({ deltaY: 16, deltaMode: 0 }));
  });
});
