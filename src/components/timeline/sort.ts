import { latestTime, nodeEnds, type TimelineNode } from './model.ts';

/** Track order: `'time'` keeps the input order, `'duration'` puts the shortest total node duration on top. */
export type TimelineSort = 'time' | 'duration';

export const SORTS: readonly TimelineSort[] = ['time', 'duration'];

export function isSort(value: unknown): value is TimelineSort {
  return SORTS.includes(value as TimelineSort);
}

/**
 * Sum of node durations; overlapping nodes count separately. An open node runs up to the next node of its track (see
 * `nodeEnds`), or else up to `latest` (see `latestTime`).
 */
export function trackDuration(
  nodes: readonly Pick<TimelineNode, 'start' | 'end'>[],
  latest: number = Number.NEGATIVE_INFINITY,
): number {
  const ends = nodeEnds(nodes);
  return nodes.reduce((sum, { start }, index) => sum + Math.max(0, (ends[index] ?? latest) - start), 0);
}

/** Input positions of the tracks in display order. Ties keep the input order. */
export function trackOrder(tracks: readonly { nodes: readonly TimelineNode[] }[], sort: TimelineSort): number[] {
  const order = tracks.map((_, index) => index);
  if (sort === 'time') return order;
  const latest = latestTime(tracks);
  const durations = tracks.map(({ nodes }) => trackDuration(nodes, latest));
  return order.sort((a, b) => durations[a]! - durations[b]! || a - b);
}
