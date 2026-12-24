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

// Trackpad pinch sends small deltas, mouse wheels ~100 px per notch: exponential keeps both smooth and symmetric
const WHEEL_ZOOM_SENSITIVITY = 0.01;

/** Zoom multiplier for a ctrl/cmd + wheel event (trackpad pinch is reported the same way): scrolling up zooms in. */
export function wheelZoomFactor(event: Pick<WheelLike, 'deltaY' | 'deltaMode'>): number {
  const delta = event.deltaMode === 1 ? event.deltaY * LINE_PX : event.deltaY;
  return Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY);
}
