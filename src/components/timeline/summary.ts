import { latestTime, nodeEnds, type TimelineTrack } from './model.ts';
import type { NodeRef } from './nodeSelection.ts';

export interface TimelineSummary {
  /** Earliest start to latest start or end across all tracks, in the input's units; 0 without nodes. */
  total: number;
  /** Nodes in all tracks. */
  count: number;
  /** First node with the longest duration in track then input order; `null` without nodes. */
  longest: NodeRef | null;
  /** First node with the shortest duration in track then input order; `null` without nodes. */
  shortest: NodeRef | null;
}

/** Open nodes count up to the next node of their track (see `nodeEnds`), or else up to the latest time. */
export function summarizeTimeline(tracks: readonly TimelineTrack[]): TimelineSummary {
  const max = latestTime(tracks);
  let count = 0;
  let min = Number.POSITIVE_INFINITY;
  let longest: NodeRef | null = null;
  let shortest: NodeRef | null = null;
  let longestDuration = Number.NEGATIVE_INFINITY;
  let shortestDuration = Number.POSITIVE_INFINITY;
  // One pass instead of flatMap + sorts: large timelines hold thousands of nodes
  for (const [track, { nodes }] of tracks.entries()) {
    const ends = nodeEnds(nodes);
    for (const [index, { start }] of nodes.entries()) {
      count += 1;
      min = Math.min(min, start);
      const duration = (ends[index] ?? max) - start;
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
