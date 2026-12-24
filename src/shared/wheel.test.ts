import { describe, expect, it } from 'vitest';
import { horizontalWheelDelta, wheelZoomFactor } from './wheel.ts';

const wheel = (deltaX: number, deltaY: number, extra: { deltaMode?: number; shiftKey?: boolean } = {}) => ({
  deltaX,
  deltaY,
  deltaMode: extra.deltaMode ?? 0,
  shiftKey: extra.shiftKey ?? false,
});

describe('horizontalWheelDelta', () => {
  it('uses deltaX for horizontal gestures', () => {
    expect(horizontalWheelDelta(wheel(30, 4), 1000)).toBe(30);
    expect(horizontalWheelDelta(wheel(-30, 4), 1000)).toBe(-30);
  });

  it('ignores vertical gestures so the page keeps scrolling', () => {
    expect(horizontalWheelDelta(wheel(3, 40), 1000)).toBe(0);
  });

  it('maps shift + vertical wheel to horizontal', () => {
    expect(horizontalWheelDelta(wheel(0, 40, { shiftKey: true }), 1000)).toBe(40);
  });

  it('converts line and page delta modes to px', () => {
    expect(horizontalWheelDelta(wheel(3, 0, { deltaMode: 1 }), 1000)).toBe(48);
    expect(horizontalWheelDelta(wheel(1, 0, { deltaMode: 2 }), 1000)).toBe(1000);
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
