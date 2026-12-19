/**
 * The time cursor: follows the pointer over the ruler until a click pins it. Clicking another time moves the pin;
 * clicking the pinned cursor itself releases it.
 * `at` is an absolute time (input units); `null` means hidden (pointer outside the ruler and nothing pinned).
 */
export type TimeSelection = { pinned: false; at: number | null } | { pinned: true; at: number };

export const NO_SELECTION: TimeSelection = { pinned: false, at: null };

/** Pointer moved to `at`, or left the ruler (`null`). A pinned cursor ignores it. */
export function hoverSelection(selection: TimeSelection, at: number | null): TimeSelection {
  return selection.pinned ? selection : { pinned: false, at };
}

/** Click on the ruler at `at`: pins a free cursor there, or moves a pinned one. */
export function pinSelection(at: number): TimeSelection {
  return { pinned: true, at };
}

/** Click on the pinned cursor: it follows the pointer again from `at`, or hides when the pointer is off the ruler. */
export function releaseSelection(at: number | null): TimeSelection {
  return { pinned: false, at };
}

/**
 * Pointer x -> time offset from the origin, clamped to the timeline.
 * Linear over the content box: offset 0 lands on the first node's left edge and `span` on the last node's right edge
 * (nodes give up half a gap on each side, so the edges are exactly the content box edges).
 */
export function offsetAtPointer(pointerX: number, contentLeft: number, contentWidth: number, span: number): number {
  if (contentWidth <= 0) return 0;
  return Math.min(Math.max((pointerX - contentLeft) / contentWidth, 0), 1) * span;
}
