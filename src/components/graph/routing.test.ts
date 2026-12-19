import { describe, expect, it } from 'vitest';
import { edgeLabelAnchor, pathData, routeEdge, withArrow, type Rect } from './routing.ts';

const box = (x: number, y: number): Rect => ({ x, y, width: 100, height: 40 });
const GUTTER = 20;

describe('routeEdge', () => {
  it('goes straight down within a column', () => {
    expect(routeEdge(box(0, 0), box(0, 100), GUTTER)).toEqual([
      { x: 50, y: 40 },
      { x: 50, y: 100 },
    ]);
  });

  it('goes straight right on the same row', () => {
    expect(routeEdge(box(0, 0), box(200, 0), GUTTER)).toEqual([
      { x: 100, y: 20 },
      { x: 200, y: 20 },
    ]);
  });

  it('bends in the gutter right after the source for targets to the right', () => {
    expect(routeEdge(box(0, 0), box(400, 100), GUTTER)).toEqual([
      { x: 100, y: 20 },
      { x: 120, y: 20 },
      { x: 120, y: 120 },
      { x: 400, y: 120 },
    ]);
  });

  it('never bends past the target when the gap is narrower than the gutter', () => {
    const points = routeEdge(box(0, 0), box(110, 100), GUTTER);
    expect(points[1]!.x).toBe(110);
  });

  it('loops through the right gutter for a target above in the same column', () => {
    expect(routeEdge(box(0, 100), box(0, 0), GUTTER)).toEqual([
      { x: 100, y: 120 },
      { x: 120, y: 120 },
      { x: 120, y: 20 },
      { x: 100, y: 20 },
    ]);
  });

  it('leaves vertically and enters from the right for targets to the left', () => {
    expect(routeEdge(box(200, 0), box(0, 100), GUTTER)).toEqual([
      { x: 250, y: 40 },
      { x: 250, y: 120 },
      { x: 100, y: 120 },
    ]);
    expect(routeEdge(box(200, 100), box(0, 0), GUTTER)[0]).toEqual({ x: 250, y: 100 });
  });

  it('goes straight left on the same row', () => {
    expect(routeEdge(box(200, 0), box(0, 0), GUTTER)).toEqual([
      { x: 200, y: 20 },
      { x: 100, y: 20 },
    ]);
  });

  it('uses the shared span of partially overlapping columns', () => {
    const points = routeEdge(box(0, 0), box(50, 100), GUTTER);
    expect(points.map((p) => p.x)).toEqual([75, 75]);
  });
});

describe('edgeLabelAnchor', () => {
  it('puts labels of vertical edges beside the middle', () => {
    expect(edgeLabelAnchor([{ x: 50, y: 40 }, { x: 50, y: 100 }])).toEqual({ x: 54, y: 70, align: 'beside' });
  });

  it('centres labels on horizontal edges', () => {
    expect(edgeLabelAnchor([{ x: 100, y: 20 }, { x: 200, y: 20 }])).toEqual({ x: 150, y: 20, align: 'on' });
  });

  it('labels the gutter bend of edges to the right, the exit of edges to the left', () => {
    expect(edgeLabelAnchor(routeEdge(box(0, 0), box(400, 100), GUTTER))).toEqual({ x: 120, y: 70, align: 'along' });
    expect(edgeLabelAnchor(routeEdge(box(200, 0), box(0, 100), GUTTER)).align).toBe('beside');
  });
});

describe('pathData', () => {
  it('draws straight lines without corners', () => {
    expect(pathData([{ x: 0, y: 0 }, { x: 10, y: 0 }], 6)).toBe('M0,0L10,0');
  });

  it('rounds corners and shrinks the radius on short segments', () => {
    expect(pathData([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 4 }], 6)).toBe('M0,0L18,0Q20,0 20,2L20,4');
  });

  it('returns an empty path for no points', () => {
    expect(pathData([], 6)).toBe('');
  });
});

describe('withArrow', () => {
  it('shortens the line by the arrow length and points the head along the last segment', () => {
    const { line, head } = withArrow([{ x: 0, y: 0 }, { x: 0, y: 100 }], 8, 6);
    expect(line.at(-1)).toEqual({ x: 0, y: 92 });
    expect(head[0]).toEqual({ x: 0, y: 100 });
    expect(head.slice(1).map((p) => p.y)).toEqual([92, 92]);
    expect(head.slice(1).map((p) => Math.abs(p.x))).toEqual([3, 3]);
  });

  it('never makes the head longer than the last segment', () => {
    const { line } = withArrow([{ x: 0, y: 0 }, { x: 4, y: 0 }], 8, 6);
    expect(line.at(-1)).toEqual({ x: 0, y: 0 });
  });
});
