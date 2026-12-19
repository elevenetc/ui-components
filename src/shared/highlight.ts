/** How nodes are coloured: by their own colour (or the theme colour), or by duration. */
export type Highlight = 'default' | 'heatmap';

export const HIGHLIGHTS: readonly Highlight[] = ['default', 'heatmap'];

export function isHighlight(value: unknown): value is Highlight {
  return HIGHLIGHTS.includes(value as Highlight);
}

export interface DurationRange {
  min: number;
  max: number;
}

/** Shortest and longest duration; `null` when there are none. */
export function durationRangeOf(durations: readonly number[]): DurationRange | null {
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
