import { describe, expect, it } from 'vitest';
import { HIDDEN, JOIN_END, JOIN_START, joinAttribute, resolveCollisions, resolveTickCollisions } from './collisions.ts';

const GAP = 3;

describe('resolveCollisions', () => {
  it('leaves correctly spaced nodes alone', () => {
    const { flags } = resolveCollisions(
      [
        { left: 0, right: 10 },
        { left: 13, right: 20 },
        { left: 22.6, right: 30 }, // sub-pixel rounding within tolerance
      ],
      GAP
    );
    expect([...flags]).toEqual([0, 0, 0]);
  });

  it('joins neighbours closer than the gap that do not overlap', () => {
    const { flags } = resolveCollisions(
      [
        { left: 0, right: 10 },
        { left: 11, right: 13 },
        { left: 20, right: 30 },
      ],
      GAP
    );
    expect([...flags]).toEqual([JOIN_END, JOIN_START, 0]);
  });

  it('hides the narrower of two overlapping nodes', () => {
    const { flags: thinFirst } = resolveCollisions(
      [
        { left: 0, right: 2 },
        { left: 1, right: 20 },
      ],
      GAP
    );
    expect([...thinFirst]).toEqual([HIDDEN, 0]);

    const { flags: thinSecond } = resolveCollisions(
      [
        { left: 0, right: 20 },
        { left: 19, right: 21 },
      ],
      GAP
    );
    expect([...thinSecond]).toEqual([0, HIDDEN]);
  });

  it('collapses a chain of overlaps and joins the survivors', () => {
    const { flags } = resolveCollisions(
      [
        { left: 0, right: 10 }, // survives
        { left: 11, right: 13 }, // hidden by the next, wider node
        { left: 12, right: 14.5 }, // survives, 1px after the first -> joined
        { left: 13.5, right: 15.5 }, // overlaps the previous survivor, narrower -> hidden
        { left: 40, right: 50 },
      ],
      GAP
    );
    expect([...flags]).toEqual([JOIN_END, HIDDEN, JOIN_START, HIDDEN, 0]);
  });

  it('rechecks the earlier survivor after hiding a narrower one', () => {
    const { flags } = resolveCollisions(
      [
        { left: 0, right: 3 },
        { left: 4, right: 6 }, // 1px after the first
        { left: 5, right: 40 }, // overlaps the second, wider -> second hidden; 2px after the first -> joined
      ],
      GAP
    );
    expect([...flags]).toEqual([JOIN_END, HIDDEN, JOIN_START]);
  });

  it('extends the earlier joined node to meet the next one flush, with a small overlap', () => {
    const { extend } = resolveCollisions(
      [
        { left: 0, right: 10 },
        { left: 11, right: 13 }, // 1px slit -> extend previous by 1 + 0.5
        { left: 13, right: 15 }, // touching (0px) -> extend previous by 0.5
        { left: 30, right: 40 },
      ],
      GAP
    );
    expect([...extend]).toEqual([1.5, 0.5, 0, 0]);
  });

  it('handles empty and single inputs', () => {
    expect(resolveCollisions([], GAP).flags).toHaveLength(0);
    expect([...resolveCollisions([{ left: 0, right: 1 }], GAP).flags]).toEqual([0]);
  });
});

describe('joinAttribute', () => {
  it('maps flags to attribute values', () => {
    expect(joinAttribute(0)).toBeNull();
    expect(joinAttribute(HIDDEN)).toBeNull();
    expect(joinAttribute(JOIN_START)).toBe('start');
    expect(joinAttribute(JOIN_END)).toBe('end');
    expect(joinAttribute(JOIN_START | JOIN_END)).toBe('start end');
  });
});

describe('resolveTickCollisions', () => {
  const SPACING = 8;

  it('keeps ticks that have room', () => {
    const hidden = resolveTickCollisions(
      [
        { left: 0, right: 30 },
        { left: 40, right: 70 },
        { left: 100, right: 130 },
      ],
      SPACING
    );
    expect([...hidden]).toEqual([0, 0, 0]);
  });

  it('hides ticks that collide with the previous kept one', () => {
    const hidden = resolveTickCollisions(
      [
        { left: 0, right: 30 },
        { left: 20, right: 50 }, // overlaps the first
        { left: 35, right: 65 }, // too close to the first (needs 38)
        { left: 40, right: 70 },
        { left: 200, right: 230 },
      ],
      SPACING
    );
    expect([...hidden]).toEqual([0, 1, 1, 0, 0]);
  });

  it('prefers the last tick over earlier ones, but never over the first', () => {
    const lastWins = resolveTickCollisions(
      [
        { left: 0, right: 30 },
        { left: 100, right: 130 },
        { left: 110, right: 140 }, // last: collides with the middle one -> the middle one yields
      ],
      SPACING
    );
    expect([...lastWins]).toEqual([0, 1, 0]);

    const firstWins = resolveTickCollisions(
      [
        { left: 0, right: 30 },
        { left: 10, right: 40 },
      ],
      SPACING
    );
    expect([...firstWins]).toEqual([0, 1]);
  });
});
