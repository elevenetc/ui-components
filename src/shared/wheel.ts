export interface WheelLike {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shiftKey: boolean;
}

const LINE_PX = 16;

/**
 * Horizontal scroll in px requested by a wheel/trackpad event, or 0 when the gesture is vertical
 * (vertical gestures keep scrolling the page). Shift + vertical wheel means horizontal, as browsers do natively.
 */
export function horizontalWheelDelta(event: WheelLike, pageWidthPx: number): number {
  const { deltaX, deltaY } = event;
  const delta = event.shiftKey && deltaX === 0 ? deltaY : Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : 0;
  if (event.deltaMode === 1) return delta * LINE_PX; // DOM_DELTA_LINE
  if (event.deltaMode === 2) return delta * pageWidthPx; // DOM_DELTA_PAGE
  return delta;
}
