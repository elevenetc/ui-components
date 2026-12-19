import { describe, expect, it } from 'vitest';
import { anchoredScrollLeft, clampZoom, maxZoomFor, MAX_CONTENT_PX } from './zoom.ts';

describe('maxZoomFor', () => {
  it('returns the largest power of two that keeps content under the cap', () => {
    const zoom = maxZoomFor(1000);
    expect(zoom).toBe(4096);
    expect(zoom * 1000).toBeLessThanOrEqual(MAX_CONTENT_PX);
    expect(zoom * 2 * 1000).toBeGreaterThan(MAX_CONTENT_PX);
  });

  it('never goes below 1', () => {
    expect(maxZoomFor(0)).toBe(1);
    expect(maxZoomFor(MAX_CONTENT_PX * 2)).toBe(1);
  });
});

describe('clampZoom', () => {
  it('keeps zoom within [1, max]', () => {
    expect(clampZoom(0.5, 8)).toBe(1);
    expect(clampZoom(4, 8)).toBe(4);
    expect(clampZoom(16, 8)).toBe(8);
  });
});

describe('anchoredScrollLeft', () => {
  it('keeps the viewport centre on the same time when zooming in', () => {
    // centre at 500 of 1000 (ratio 0.5) -> 1000 of 2000, minus half the viewport
    expect(anchoredScrollLeft({ scrollLeft: 0, clientWidth: 1000, scrollWidth: 1000 }, 2000)).toBe(500);
  });

  it('keeps an off-centre position when zooming out', () => {
    // centre at 1500 of 4000 (ratio 0.375) -> 750 of 2000, minus 500
    expect(anchoredScrollLeft({ scrollLeft: 1000, clientWidth: 1000, scrollWidth: 4000 }, 2000)).toBe(250);
  });
});
