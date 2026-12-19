import { describe, expect, it } from 'vitest';
import { hoverSelection, isDrag, isPending, NO_SELECTION, replayTime, offsetAtPointer, pinSelection, releaseSelection } from './selection.ts';

describe('hoverSelection', () => {
  it('follows the pointer while free', () => {
    expect(hoverSelection(NO_SELECTION, 5)).toEqual({ pinned: false, at: 5 });
  });

  it('hides when the pointer leaves', () => {
    expect(hoverSelection({ pinned: false, at: 5 }, null)).toEqual(NO_SELECTION);
  });

  it('ignores the pointer while pinned', () => {
    const pinned = { pinned: true, at: 3 } as const;
    expect(hoverSelection(pinned, 8)).toBe(pinned);
    expect(hoverSelection(pinned, null)).toBe(pinned);
  });
});

describe('pinSelection', () => {
  it('pins at the click, whether free or already pinned elsewhere', () => {
    expect(pinSelection(4)).toEqual({ pinned: true, at: 4 });
  });
});

describe('releaseSelection', () => {
  it('follows the pointer again from the click', () => {
    expect(releaseSelection(9)).toEqual({ pinned: false, at: 9 });
  });

  it('hides when released off the ruler', () => {
    expect(releaseSelection(null)).toEqual(NO_SELECTION);
  });

  it('a released cursor follows hover again', () => {
    expect(hoverSelection(releaseSelection(9), 3)).toEqual({ pinned: false, at: 3 });
  });
});

describe('offsetAtPointer', () => {
  it('maps linearly over the content box', () => {
    expect(offsetAtPointer(150, 100, 200, 40)).toBe(10);
  });

  it('clamps outside the content box', () => {
    expect(offsetAtPointer(50, 100, 200, 40)).toBe(0);
    expect(offsetAtPointer(500, 100, 200, 40)).toBe(40);
  });

  it('works for a scrolled content box (left is negative)', () => {
    expect(offsetAtPointer(0, -1000, 2000, 100)).toBe(50);
  });

  it('returns 0 before layout', () => {
    expect(offsetAtPointer(10, 0, 0, 40)).toBe(0);
  });
});

describe('isDrag', () => {
  it('treats jitter as a click', () => {
    expect(isDrag(100, 102)).toBe(false);
    expect(isDrag(100, 98)).toBe(false);
  });

  it('counts travel in either direction as a drag', () => {
    expect(isDrag(100, 103)).toBe(true);
    expect(isDrag(100, 97)).toBe(true);
  });
});

describe('replayTime', () => {
  it('is the pinned time only', () => {
    expect(replayTime({ pinned: true, at: 4 })).toBe(4);
    expect(replayTime({ pinned: false, at: 4 })).toBeNull();
    expect(replayTime(NO_SELECTION)).toBeNull();
  });
});

describe('isPending', () => {
  it('marks nodes starting after the time', () => {
    expect(isPending(5, 4)).toBe(true);
  });

  it('treats started and running nodes as happened', () => {
    expect(isPending(5, 5)).toBe(false);
    expect(isPending(5, 6)).toBe(false);
  });

  it('marks nothing without a time', () => {
    expect(isPending(5, null)).toBe(false);
  });
});
