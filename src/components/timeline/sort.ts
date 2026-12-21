import type { TimelineNode } from './model.ts';

/** Track order: `'time'` keeps the input order, `'duration'` puts the shortest total node duration on top. */
export type TimelineSort = 'time' | 'duration';

export const SORTS: readonly TimelineSort[] = ['time', 'duration'];

export function isSort(value: unknown): value is TimelineSort {
  return SORTS.includes(value as TimelineSort);
}

/** Sum of node durations; overlapping nodes count separately. */
export function trackDuration(nodes: readonly Pick<TimelineNode, 'start' | 'end'>[]): number {
  return nodes.reduce((sum, { start, end }) => sum + (end - start), 0);
}

/** Input positions of the tracks in display order. Ties keep the input order. */
export function trackOrder(tracks: readonly { nodes: readonly TimelineNode[] }[], sort: TimelineSort): number[] {
  const order = tracks.map((_, index) => index);
  if (sort === 'time') return order;
  const durations = tracks.map(({ nodes }) => trackDuration(nodes));
  return order.sort((a, b) => durations[a]! - durations[b]! || a - b);
}
