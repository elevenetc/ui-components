import type { TimelineTrack } from './model.ts';

/** A node by position in the input: `tracks[track].nodes[index]`. */
export interface NodeRef {
  track: number;
  index: number;
}

export function sameNode(a: NodeRef | null, b: NodeRef | null): boolean {
  return a === b || (a !== null && b !== null && a.track === b.track && a.index === b.index);
}

/** Click on a node: selects it, or unselects it when it is already selected. */
export function toggleNode(selected: NodeRef | null, clicked: NodeRef): NodeRef | null {
  return sameNode(selected, clicked) ? null : clicked;
}

/** Keeps the selection across data updates while the position still exists; otherwise drops it. */
export function nodeInTracks(ref: NodeRef | null, tracks: readonly TimelineTrack[]): NodeRef | null {
  return ref !== null && ref.index >= 0 && ref.index < (tracks[ref.track]?.nodes.length ?? 0) ? ref : null;
}

export function assertValidNodeRef(ref: NodeRef | null, tracks: readonly TimelineTrack[]): void {
  if (ref === null) return;
  if (!Number.isInteger(ref.track) || !Number.isInteger(ref.index) || nodeInTracks(ref, tracks) === null) {
    throw new RangeError(`selectedNode {track: ${ref.track}, index: ${ref.index}} does not exist`);
  }
}
