export function clampZoom(zoom: number, min: number, max: number): number {
  return Math.min(Math.max(zoom, min), max);
}

/** One scroll axis: scrollLeft/clientWidth/scrollWidth or scrollTop/clientHeight/scrollHeight. */
export interface ScrollAxis {
  offset: number;
  viewport: number;
  content: number;
}

/**
 * Scroll offset that keeps the content under `anchor` (px from the viewport start, the centre by default)
 * in place when the content size changes.
 */
export function anchoredScroll(before: ScrollAxis, nextContent: number, anchor: number = before.viewport / 2): number {
  const ratio = (before.offset + anchor) / before.content;
  return ratio * nextContent - anchor;
}
