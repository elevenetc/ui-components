export const ZOOM_STEP = 1.25;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export interface Size {
  width: number;
  height: number;
}

/** Largest zoom (at most 1) at which the content fits into the viewport. */
export function fitZoom(viewport: Size, content: Size): number {
  if (content.width <= 0 || content.height <= 0) return 1;
  return Math.max(MIN_ZOOM, Math.min(1, viewport.width / content.width, viewport.height / content.height));
}
