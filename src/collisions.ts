export interface HorizontalRect {
  left: number;
  right: number;
}

export const JOIN_START = 1;
export const JOIN_END = 2;
export const HIDDEN = 4;

// Absorbs sub-pixel rounding of correctly spaced or merely touching nodes
const TOLERANCE_PX = 0.5;

export interface Collisions {
  flags: Uint8Array;
  /** Px to widen a JOIN_END node so it meets the next visible node flush (no stray sub-gap slit). */
  extend: Float32Array;
}

// Joined nodes overlap slightly so pixel snapping can never reopen a hairline between them
const JOIN_OVERLAP_PX = 0.5;

/**
 * Resolves nodes that min-width pushed into each other (too many nodes for the available pixels):
 * - overlapping nodes: the narrower one is hidden, so slivers never stack on top of each other
 * - remaining neighbours closer than the gap: merged into one flush bar with squared inner corners
 *
 * Rects must be in time order.
 */
export function resolveCollisions(rects: readonly HorizontalRect[], gapPx: number): Collisions {
  const flags = new Uint8Array(rects.length);
  const extend = new Float32Array(rects.length);
  const visible: number[] = [];

  rects.forEach((rect, index) => {
    while (visible.length > 0) {
      const top = rects[visible.at(-1)!]!;
      if (rect.left >= top.right - TOLERANCE_PX) break;
      if (width(top) < width(rect)) {
        flags[visible.pop()!] = HIDDEN;
      } else {
        flags[index] = HIDDEN;
        return;
      }
    }
    visible.push(index);
  });

  for (let i = 1; i < visible.length; i++) {
    const previous = visible[i - 1]!;
    const current = visible[i]!;
    const space = rects[current]!.left - rects[previous]!.right;
    if (space < gapPx - TOLERANCE_PX) {
      flags[previous]! |= JOIN_END;
      flags[current]! |= JOIN_START;
      extend[previous] = Math.max(space, 0) + JOIN_OVERLAP_PX;
    }
  }
  return { flags, extend };
}

/**
 * Hides ruler ticks whose labels would collide. Greedy left to right, except the last tick
 * (end of the timeline) wins over earlier ones, so both ends of the range stay labelled.
 * Returns 1 for hidden ticks. Rects must be in time order.
 */
export function resolveTickCollisions(rects: readonly HorizontalRect[], spacingPx: number): Uint8Array {
  const hidden = new Uint8Array(rects.length);
  const kept: number[] = [];
  const lastIndex = rects.length - 1;

  rects.forEach((rect, index) => {
    while (kept.length > 0) {
      const top = rects[kept.at(-1)!]!;
      if (rect.left >= top.right + spacingPx) break;
      // The first tick is never given up, so the last one yields to it on a tiny timeline
      if (index === lastIndex && kept.length > 1) {
        hidden[kept.pop()!] = 1;
      } else {
        hidden[index] = 1;
        return;
      }
    }
    kept.push(index);
  });
  return hidden;
}

function width(rect: HorizontalRect): number {
  return rect.right - rect.left;
}

export function joinAttribute(flags: number): string | null {
  const sides = [flags & JOIN_START && 'start', flags & JOIN_END && 'end'].filter(Boolean);
  return sides.length > 0 ? sides.join(' ') : null;
}
