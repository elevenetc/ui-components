import { describe, expect, it } from 'vitest';
import { anchoredScroll, clampZoom } from './zoom.ts';

describe('clampZoom', () => {
  it('keeps zoom within [min, max]', () => {
    expect(clampZoom(0.5, 1, 8)).toBe(1);
    expect(clampZoom(4, 1, 8)).toBe(4);
    expect(clampZoom(16, 1, 8)).toBe(8);
  });
});

describe('anchoredScroll', () => {
  it('keeps the viewport centre in place when zooming in', () => {
    // centre at 500 of 1000 (ratio 0.5) -> 1000 of 2000, minus half the viewport
    expect(anchoredScroll({ offset: 0, viewport: 1000, content: 1000 }, 2000)).toBe(500);
  });

  it('keeps an off-centre position when zooming out', () => {
    // centre at 1500 of 4000 (ratio 0.375) -> 750 of 2000, minus 500
    expect(anchoredScroll({ offset: 1000, viewport: 1000, content: 4000 }, 2000)).toBe(250);
  });

  it('keeps a custom anchor (e.g. the pointer) in place', () => {
    // point at 100 of 1000 -> 200 of 2000, still 100 px from the viewport start
    expect(anchoredScroll({ offset: 0, viewport: 1000, content: 1000 }, 2000, 100)).toBe(100);
  });
});
