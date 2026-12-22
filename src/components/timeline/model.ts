import { isSafeCssColor } from '../../shared/color.ts';

export interface TimelineNode {
  name: string;
  start: number;
  /**
   * Missing (or `null`) for a node that started but has no end event yet: it runs up to the latest time on the
   * timeline and is drawn fading out.
   */
  end?: number | null;
  /** Shown in the details panel when the node is selected. */
  metadata?: Readonly<Record<string, string>>;
}

/** One bar of a composite timeline. */
export interface TimelineTrack {
  /** Accessible name of the bar. Defaults to `subtitle`. */
  label?: string;
  /** Visible heading above the bar. */
  subtitle?: string;
  /** CSS colour of this track's nodes. Defaults to `--timeline-node-bg`. */
  color?: string;
  nodes: readonly TimelineNode[];
}

export interface TimelineItem {
  name: string;
  /** Position in the track's input `nodes` (items are sorted by time, so it can differ from the item's position). */
  index: number;
  /** Offset from the earliest start of all tracks, so CSS never sees large absolute values (e.g. epoch ms). */
  start: number;
  /** Drawn end. An open node runs past the latest known time to the end of the timeline (see `OPEN_TAIL`). */
  end: number;
  /** Set when the node has no end of its own. */
  open?: true;
}

export interface TrackLayout {
  label?: string;
  subtitle?: string;
  color?: string;
  items: readonly TimelineItem[];
}

export interface TimelineLayout {
  /** Earliest start across all tracks, in the input's units; `origin + offset` is the absolute time. */
  origin: number;
  /** Shared by all tracks, so they line up on one time axis. */
  span: number;
  /** Latest start or end, as an offset: open nodes are known to have run at least until then. */
  latest: number;
  tracks: readonly TrackLayout[];
}

/**
 * With open nodes the timeline runs past the latest known time by this share of its range. Otherwise an open node
 * starting at the latest time would have no length and could not show it is still running.
 */
export const OPEN_TAIL = 0.1;

/** Arranges tracks on a shared time axis. A single timeline is a composite with one track. */
export function composeTimeline(tracks: readonly TimelineTrack[]): TimelineLayout {
  tracks.forEach((track, trackIndex) => {
    assertValidColor(track.color, trackIndex);
    track.nodes.forEach((node, index) => assertValidNode(node, trackIndex, index));
  });

  const all = tracks.flatMap((track) => track.nodes);
  if (all.length === 0) {
    return { origin: 0, span: 1, latest: 0, tracks: tracks.map(({ label, subtitle, color }) => ({ label, subtitle, color, items: [] })) };
  }

  const origin = all.reduce((acc, node) => Math.min(acc, node.start), Number.POSITIVE_INFINITY);
  const latest = latestTime(tracks) - origin;
  const ends = tracks.map(({ nodes }) => nodeEnds(nodes));
  // A single point in time has no range: any tail fills the whole width
  const end = ends.some((track) => track.includes(null)) ? latest + (latest * OPEN_TAIL || 1) : latest;
  const trackLayouts = tracks.map(({ label, subtitle, color, nodes }, track) => ({
    label,
    subtitle,
    color,
    items: nodes
      .map((node, index): TimelineItem => {
        const own = ends[track]![index]!;
        return {
          name: node.name,
          index,
          start: node.start - origin,
          end: own === null ? end : own - origin,
          ...(isOpen(node) && { open: true as const }),
        };
      })
      .sort((a, b) => a.start - b.start || a.end - b.end),
  }));

  return {
    origin,
    // A zero span would divide by zero in CSS calc()
    span: end || 1,
    latest,
    tracks: trackLayouts,
  };
}

export function isOpen(node: Pick<TimelineNode, 'end'>): boolean {
  return node.end === undefined || node.end === null;
}

/** Latest start or end across all tracks: where open nodes end. `-Infinity` without nodes. */
export function latestTime(tracks: readonly TimelineTrack[]): number {
  let max = Number.NEGATIVE_INFINITY;
  for (const { nodes } of tracks) {
    for (const { start, end } of nodes) max = Math.max(max, start, end ?? start);
  }
  return max;
}

/**
 * End of every node of one track, by input position: its own end; for an open node, the start of the next node of the
 * track that starts later (it fades out right before it), or `null` when none does (it runs to the end of the timeline).
 */
export function nodeEnds(nodes: readonly Pick<TimelineNode, 'start' | 'end'>[]): (number | null)[] {
  const byStart = nodes.map((_, index) => index).sort((a, b) => nodes[b]!.start - nodes[a]!.start);
  const ends: (number | null)[] = nodes.map(({ end }) => end ?? null);
  // Latest start first: `next` is the closest start strictly after the current one; nodes sharing a start don't count
  let next: number | null = null;
  let groupStart: number | null = null;
  let groupNext: number | null = null;
  for (const index of byStart) {
    const { start } = nodes[index]!;
    if (start !== groupStart) {
      groupNext = next;
      groupStart = start;
    }
    if (ends[index] === null) ends[index] = groupNext;
    next = start;
  }
  return ends;
}

/** Known duration of a laid out item: an open one counts at most up to `latest` (see `TimelineLayout`), not into the tail. */
export function itemDuration(item: TimelineItem, latest: number): number {
  return (item.open ? Math.min(item.end, latest) : item.end) - item.start;
}

function assertValidColor(color: string | undefined, trackIndex: number): void {
  if (color === undefined) return;
  if (!isSafeCssColor(color)) {
    throw new TypeError(`Track #${trackIndex}: color must be a CSS colour string, got ${JSON.stringify(color)}`);
  }
}

function assertValidNode(node: TimelineNode, trackIndex: number, index: number): void {
  const where = `Track #${trackIndex}, node #${index}`;
  if (typeof node.name !== 'string') {
    throw new TypeError(`${where}: name must be a string`);
  }
  if (!Number.isFinite(node.start)) {
    throw new RangeError(`${where} "${node.name}": start must be a finite number`);
  }
  const { end } = node;
  if (end !== undefined && end !== null) {
    if (!Number.isFinite(end)) {
      throw new RangeError(`${where} "${node.name}": end must be a finite number, null or missing`);
    }
    if (end < node.start) {
      throw new RangeError(`${where} "${node.name}": end (${end}) is before start (${node.start})`);
    }
  }
  if (node.metadata === undefined) return;
  if (typeof node.metadata !== 'object' || node.metadata === null || Array.isArray(node.metadata)) {
    throw new TypeError(`${where} "${node.name}": metadata must be an object of strings`);
  }
  for (const [key, value] of Object.entries(node.metadata)) {
    if (typeof value !== 'string') {
      throw new TypeError(`${where} "${node.name}": metadata "${key}" must be a string, got ${typeof value}`);
    }
  }
}
