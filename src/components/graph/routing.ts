export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

/**
 * Where an edge label goes:
 * - `beside`: right of a vertical line, vertically centred
 * - `on`: centred on a horizontal line, with a background that cuts the line
 * - `along`: rotated and centred on a vertical line, with a background; fits narrow gutters at any length
 */
export interface EdgeLabelAnchor extends Point {
  align: 'beside' | 'on' | 'along';
}

const EPSILON = 0.5;
const LABEL_OFFSET = 4;

/**
 * Orthogonal route from source to target. Edges may cross nodes; there is no obstacle avoidance.
 * - target below, columns overlapping: straight down
 * - target above, columns overlapping: out right, up through the gutter, back in from the right
 * - target to the right: out right, bend in the gutter right after the source, in from the left
 * - target to the left: vertical out of the source, then horizontally into the target's right side
 */
export function routeEdge(source: Rect, target: Rect, gutter: number): Point[] {
  const sRight = source.x + source.width;
  const tRight = target.x + target.width;
  const sCy = source.y + source.height / 2;
  const tCy = target.y + target.height / 2;
  const columnsOverlap = target.x < sRight - EPSILON && source.x < tRight - EPSILON;

  if (columnsOverlap) {
    if (target.y >= source.y + source.height) {
      const x = (Math.max(source.x, target.x) + Math.min(sRight, tRight)) / 2;
      return [
        { x, y: source.y + source.height },
        { x, y: target.y },
      ];
    }
    const bendX = Math.max(sRight, tRight) + gutter;
    return [
      { x: sRight, y: sCy },
      { x: bendX, y: sCy },
      { x: bendX, y: tCy },
      { x: tRight, y: tCy },
    ];
  }

  const sameRow = Math.abs(sCy - tCy) < EPSILON;
  if (target.x >= sRight) {
    if (sameRow) {
      return [
        { x: sRight, y: sCy },
        { x: target.x, y: sCy },
      ];
    }
    const bendX = Math.min(sRight + gutter, target.x);
    return [
      { x: sRight, y: sCy },
      { x: bendX, y: sCy },
      { x: bendX, y: tCy },
      { x: target.x, y: tCy },
    ];
  }

  if (sameRow) {
    return [
      { x: source.x, y: sCy },
      { x: tRight, y: sCy },
    ];
  }
  const sCx = source.x + source.width / 2;
  return [
    { x: sCx, y: tCy > sCy ? source.y + source.height : source.y },
    { x: sCx, y: tCy },
    { x: tRight, y: tCy },
  ];
}

/**
 * Single segments get a centred label. Bent edges label their longest vertical segment: for edges to the right
 * that is the bend in the gutter, where a horizontal label would run into the next column.
 */
export function edgeLabelAnchor(points: readonly Point[]): EdgeLabelAnchor {
  const first = points[0]!;
  const second = points[1] ?? first;
  const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  if (points.length <= 2) {
    const center = middle(first, second);
    return isVertical(first, second) ? { x: center.x + LABEL_OFFSET, y: center.y, align: 'beside' } : { ...center, align: 'on' };
  }
  // Edges to the left leave their source vertically, outside any gutter: label beside that first segment
  if (isVertical(first, second)) {
    return { x: first.x + LABEL_OFFSET, y: (first.y + second.y) / 2, align: 'beside' };
  }
  const segments = points.slice(1).map((point, index) => [points[index]!, point] as const);
  const verticals = segments.filter(([a, b]) => isVertical(a, b));
  const [a, b] = verticals.reduce((best, segment) =>
    Math.abs(segment[1].y - segment[0].y) > Math.abs(best[1].y - best[0].y) ? segment : best
  , verticals[0] ?? segments[0]!);
  return { ...middle(a, b), align: isVertical(a, b) ? 'along' : 'on' };
}

function isVertical(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < EPSILON;
}

/** SVG path through the points with rounded corners. The radius shrinks on short segments. */
export function pathData(points: readonly Point[], radius: number): string {
  if (points.length === 0) return '';
  const commands = [`M${fmt(points[0]!)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1]!;
    const corner = points[i]!;
    const next = points[i + 1]!;
    const r = Math.min(radius, distance(previous, corner) / 2, distance(corner, next) / 2);
    commands.push(`L${fmt(towards(corner, previous, r))}`, `Q${fmt(corner)} ${fmt(towards(corner, next, r))}`);
  }
  commands.push(`L${fmt(points.at(-1)!)}`);
  return commands.join('');
}

export interface Arrow {
  /** The route shortened by the arrow length, so a thick line does not poke through the tip. */
  line: Point[];
  /** Triangle: tip, then the two base corners. */
  head: [Point, Point, Point];
}

export function withArrow(points: readonly Point[], length: number, width: number): Arrow {
  const tip = points.at(-1)!;
  const previous = points.at(-2) ?? tip;
  const segment = distance(previous, tip);
  const size = Math.min(length, segment);
  const ux = segment === 0 ? 1 : (tip.x - previous.x) / segment;
  const uy = segment === 0 ? 0 : (tip.y - previous.y) / segment;
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  const half = width / 2;
  return {
    line: [...points.slice(0, -1), base],
    head: [tip, { x: base.x - uy * half, y: base.y + ux * half }, { x: base.x + uy * half, y: base.y - ux * half }],
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function towards(from: Point, to: Point, length: number): Point {
  const d = distance(from, to);
  if (d === 0) return from;
  return { x: from.x + ((to.x - from.x) / d) * length, y: from.y + ((to.y - from.y) / d) * length };
}

function fmt({ x, y }: Point): string {
  return `${round(x)},${round(y)}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
