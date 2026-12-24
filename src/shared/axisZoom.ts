/** Zoom of a horizontal time axis (timeline, timeline compare): a multiplier of the content width. */
export const ZOOM_STEP = 2;
// Browsers stop laying out very wide elements reliably; same cap Pierre uses for its scroll spacer
export const MAX_CONTENT_PX = 8_000_000;

/** Largest power-of-step zoom whose content width stays under MAX_CONTENT_PX. */
export function maxZoomFor(viewportWidthPx: number): number {
  if (viewportWidthPx <= 0) return 1;
  const steps = Math.floor(Math.log(MAX_CONTENT_PX / viewportWidthPx) / Math.log(ZOOM_STEP));
  return Math.max(1, ZOOM_STEP ** steps);
}
