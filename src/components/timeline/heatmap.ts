import type { TimelineLayout } from './model.ts';

/** How nodes are coloured: by track (`color` or the theme colour), or by duration. */
export type TimelineHighlight = 'default' | 'heatmap';

export const HIGHLIGHTS: readonly TimelineHighlight[] = ['default', 'heatmap'];

export function isHighlight(value: unknown): value is TimelineHighlight {
  return HIGHLIGHTS.includes(value as TimelineHighlight);
}

export interface DurationRange {
  min: number;
  max: number;
}

/** Shortest and longest node duration across all tracks; `null` when there are no nodes. */
export function durationRange(layout: TimelineLayout): DurationRange | null {
  const durations = layout.tracks.flatMap((track) => track.items.map((item) => item.end - item.start));
  if (durations.length === 0) return null;
  // reduce, not Math.min(...): spreading 100k+ arguments overflows the call stack
  return durations.reduce(
    (range, duration) => ({ min: Math.min(range.min, duration), max: Math.max(range.max, duration) }),
    { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
  );
}

/**
 * Position of a duration between the shortest (0) and the longest (1), linear.
 * When all durations are equal there is no longest, so every node counts as shortest.
 */
export function durationHeat(duration: number, { min, max }: DurationRange): number {
  if (max === min) return 0;
  return Math.min(1, Math.max(0, (duration - min) / (max - min)));
}
