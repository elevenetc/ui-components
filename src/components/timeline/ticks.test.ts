import { describe, expect, it } from 'vitest';
import { coversVisible, niceStep, overflowingTicks, ticksIn, tickStep } from './ticks.ts';

describe('niceStep', () => {
  it('uses 1-2-5 steps below a second', () => {
    expect(niceStep(0.0013)).toBe(0.002);
    expect(niceStep(0.03)).toBe(0.05);
    expect(niceStep(0.2)).toBe(0.2);
    expect(niceStep(0.6)).toBe(1);
  });

  it('uses clock steps between a second and a day', () => {
    expect(niceStep(1)).toBe(1);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(11)).toBe(15);
    expect(niceStep(45)).toBe(60);
    expect(niceStep(200)).toBe(300);
    expect(niceStep(4000)).toBe(7200);
  });

  it('uses 1-2-5 days above a day', () => {
    expect(niceStep(90_000)).toBe(2 * 86_400);
    expect(niceStep(4 * 86_400)).toBe(5 * 86_400);
  });
});

describe('tickStep', () => {
  it('keeps marks at least the minimum spacing apart', () => {
    // 65 s over 1000 px: 80 px = 5.2 s -> 10 s
    expect(tickStep(65, 1000, 80, 1)).toBe(10);
  });

  it('converts through the value unit', () => {
    // 5.5 h in ms over 1000 px: 80 px = 26.4 min -> 30 min
    expect(tickStep(5.5 * 3_600_000, 1000, 80, 0.001)).toBe(1_800_000);
  });
});

describe('ticksIn', () => {
  it('lists multiples of the step within the window and the timeline', () => {
    expect(ticksIn(65, { step: 10, from: -100, to: 1000 })).toEqual([0, 10, 20, 30, 40, 50, 60]);
    expect(ticksIn(65, { step: 10, from: 15, to: 41 })).toEqual([20, 30, 40]);
  });

  it('keeps a tick exactly at the end despite float division', () => {
    expect(ticksIn(0.3, { step: 0.1, from: 0, to: 0.3 })).toHaveLength(4);
  });

  it('is empty for a window outside the timeline', () => {
    expect(ticksIn(10, { step: 1, from: 20, to: 30 })).toEqual([]);
  });
});

describe('coversVisible', () => {
  const window = { step: 10, from: 0, to: 100 };

  it('needs a rendered window with the same step that spans the visible range', () => {
    expect(coversVisible(window, 10, 20, 80)).toBe(true);
    expect(coversVisible(window, 5, 20, 80)).toBe(false);
    expect(coversVisible(window, 10, 20, 120)).toBe(false);
    expect(coversVisible(null, 10, 20, 80)).toBe(false);
  });
});

describe('overflowingTicks', () => {
  it('hides labels that run past the ruler edge', () => {
    expect([...overflowingTicks([30, 100, 130], 120)]).toEqual([0, 0, 1]);
  });
});
