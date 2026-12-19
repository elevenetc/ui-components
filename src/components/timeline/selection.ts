/**
 * The time cursor: follows the pointer over the ruler until a press pins it. Pressing another time moves the pin and
 * dragging keeps moving it; clicking the pinned cursor itself releases it, dragging it moves it.
 * `at` is an absolute time (input units); `null` means hidden (pointer outside the ruler and nothing pinned).
 */
export type TimeSelection = { pinned: false; at: number | null } | { pinned: true; at: number };

export const NO_SELECTION: TimeSelection = { pinned: false, at: null };

/** Time that splits happened from pending nodes: only a pinned cursor replays the timeline; a hovering one doesn't. */
export function replayTime(selection: TimeSelection): number | null {
  return selection.pinned ? selection.at : null;
}

/** A node is pending when it starts after the replay time; one running at that time has already happened. */
export function isPending(start: number, at: number | null): boolean {
  return at !== null && at < start;
}

/** Pointer moved to `at`, or left the ruler (`null`). A pinned cursor ignores it. */
export function hoverSelection(selection: TimeSelection, at: number | null): TimeSelection {
  return selection.pinned ? selection : { pinned: false, at };
}

/** Press or drag on the ruler at `at`: pins a free cursor there, or moves a pinned one. */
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

// Below this, a press on the pinned cursor is a click (release), not a drag; hands jitter a pixel or two
const DRAG_THRESHOLD_PX = 3;

/** Whether the pointer travelled far enough from the press to count as a drag. */
export function isDrag(startX: number, pointerX: number): boolean {
  return Math.abs(pointerX - startX) >= DRAG_THRESHOLD_PX;
}
