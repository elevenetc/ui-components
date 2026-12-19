import type { TimelineTrack } from './model.ts';
import type { NodeRef } from './nodeSelection.ts';

export interface TimelineSummary {
  /** Earliest start to latest end across all tracks, in the input's units; 0 without nodes. */
  total: number;
  /** Nodes in all tracks. */
  count: number;
  /** First node with the longest duration in track then input order; `null` without nodes. */
  longest: NodeRef | null;
  /** First node with the shortest duration in track then input order; `null` without nodes. */
  shortest: NodeRef | null;
}

export function summarizeTimeline(tracks: readonly TimelineTrack[]): TimelineSummary {
  let count = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let longest: NodeRef | null = null;
  let shortest: NodeRef | null = null;
  let longestDuration = Number.NEGATIVE_INFINITY;
  let shortestDuration = Number.POSITIVE_INFINITY;
  // One pass instead of flatMap + sorts: large timelines hold thousands of nodes
  for (const [track, { nodes }] of tracks.entries()) {
    for (const [index, { start, end }] of nodes.entries()) {
      count += 1;
      min = Math.min(min, start);
      max = Math.max(max, end);
      const duration = end - start;
      if (duration > longestDuration) {
        longest = { track, index };
        longestDuration = duration;
      }
      if (duration < shortestDuration) {
        shortest = { track, index };
        shortestDuration = duration;
      }
    }
  }
  return { total: count === 0 ? 0 : max - min, count, longest, shortest };
}

export interface RevealViewport {
  scrollLeft: number;
  width: number;
}

/**
 * scrollLeft that brings the content range [left, right] into view: unchanged when it is already fully visible,
 * centred when it fits, aligned to its start when it is wider than the viewport.
 */
export function revealScroll(left: number, right: number, { scrollLeft, width }: RevealViewport): number {
  if (left >= scrollLeft && right <= scrollLeft + width) return scrollLeft;
  const size = right - left;
  return Math.max(0, size >= width ? left : left - (width - size) / 2);
}
