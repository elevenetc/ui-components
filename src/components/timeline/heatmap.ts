import { durationHeat, durationRangeOf, HIGHLIGHTS, isHighlight, type DurationRange, type Highlight } from '../../shared/highlight.ts';
import type { TimelineLayout } from './model.ts';

export { durationHeat, HIGHLIGHTS, isHighlight, type DurationRange };

/** How nodes are coloured: by track (`color` or the theme colour), or by duration. */
export type TimelineHighlight = Highlight;

/** Shortest and longest node duration across all tracks; `null` when there are no nodes. */
export function durationRange(layout: TimelineLayout): DurationRange | null {
  return durationRangeOf(layout.tracks.flatMap((track) => track.items.map((item) => item.end - item.start)));
}
