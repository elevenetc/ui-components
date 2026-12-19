import type { TimelineTrack } from './model.ts';
import type { NodeRef } from './nodeSelection.ts';

/** Case-insensitive, surrounding whitespace ignored; an empty result means no search is active. */
export function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

/** Nodes whose name contains the query, in track then input order. An empty query matches nothing. */
export function matchNodes(tracks: readonly TimelineTrack[], query: string): NodeRef[] {
  const needle = normalizeQuery(query);
  if (needle === '') return [];
  return tracks.flatMap((track, trackIndex) =>
    track.nodes.flatMap((node, index) =>
      node.name.toLocaleLowerCase().includes(needle) ? [{ track: trackIndex, index }] : [],
    ),
  );
}
