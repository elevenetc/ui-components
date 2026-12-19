import type { WheelLike } from '../../shared/wheel.ts';

export const ZOOM_STEP = 1.25;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

const LINE_PX = 16;
// Trackpad pinch sends small deltas, mouse wheels ~100 px per notch: exponential keeps both smooth and symmetric
const WHEEL_SENSITIVITY = 0.01;

export interface Size {
  width: number;
  height: number;
}

/** Largest zoom (at most 1) at which the content fits into the viewport. */
export function fitZoom(viewport: Size, content: Size): number {
  if (content.width <= 0 || content.height <= 0) return 1;
  return Math.max(MIN_ZOOM, Math.min(1, viewport.width / content.width, viewport.height / content.height));
}

/** Zoom multiplier for a ctrl/cmd + wheel event: scrolling up zooms in. */
export function wheelZoomFactor(event: Pick<WheelLike, 'deltaY' | 'deltaMode'>): number {
  const delta = event.deltaMode === 1 ? event.deltaY * LINE_PX : event.deltaY;
  return Math.exp(-delta * WHEEL_SENSITIVITY);
}
