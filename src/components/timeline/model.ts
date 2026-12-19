export interface TimelineNode {
  name: string;
  start: number;
  end: number;
}

/** One bar of a composite timeline. */
export interface TimelineTrack {
  /** Accessible name of the bar. */
  label?: string;
  nodes: readonly TimelineNode[];
}

export interface TimelineItem {
  name: string;
  /** Offset from the earliest start of all tracks, so CSS never sees large absolute values (e.g. epoch ms). */
  start: number;
  end: number;
}

export interface TrackLayout {
  label?: string;
  items: readonly TimelineItem[];
}

/**
 * A ruler mark at a node boundary. `start` ticks put the label to the right of the mark,
 * `end` ticks to the left, so labels point into their node and never leave the timeline.
 */
export interface TimelineTick {
  at: number;
  kind: 'start' | 'end';
}

export interface TimelineLayout {
  /** Earliest start across all tracks, in the input's units; `origin + offset` is the absolute time. */
  origin: number;
  /** Shared by all tracks, so they line up on one time axis. */
  span: number;
  tracks: readonly TrackLayout[];
  /** One ruler for all tracks: every unique boundary of every track. */
  ticks: readonly TimelineTick[];
}

/** Arranges tracks on a shared time axis. A single timeline is a composite with one track. */
export function composeTimeline(tracks: readonly TimelineTrack[]): TimelineLayout {
  tracks.forEach((track, trackIndex) => track.nodes.forEach((node, index) => assertValidNode(node, trackIndex, index)));

  const all = tracks.flatMap((track) => track.nodes);
  if (all.length === 0) {
    return { origin: 0, span: 1, tracks: tracks.map(({ label }) => ({ label, items: [] })), ticks: [] };
  }

  const origin = all.reduce((acc, node) => Math.min(acc, node.start), Number.POSITIVE_INFINITY);
  const max = all.reduce((acc, node) => Math.max(acc, node.end), origin);
  const trackLayouts = tracks.map(({ label, nodes }) => ({
    label,
    items: [...nodes]
      .sort((a, b) => a.start - b.start || a.end - b.end)
      .map(({ name, start, end }) => ({ name, start: start - origin, end: end - origin })),
  }));

  return {
    origin,
    // A zero span would divide by zero in CSS calc()
    span: max - origin || 1,
    tracks: trackLayouts,
    ticks: buildTicks(trackLayouts.flatMap((track) => track.items)),
  };
}

function buildTicks(items: readonly TimelineItem[]): TimelineTick[] {
  const starts = new Set(items.map((item) => item.start));
  const boundaries = [...new Set(items.flatMap((item) => [item.start, item.end]))].sort((a, b) => a - b);
  const last = boundaries.at(-1);

  return boundaries.map((at) => ({
    at,
    // The first tick always points right and the last always left, keeping both labels inside the ruler
    kind: at === 0 ? 'start' : at === last ? 'end' : starts.has(at) ? 'start' : 'end',
  }));
}

function assertValidNode(node: TimelineNode, trackIndex: number, index: number): void {
  const where = `Track #${trackIndex}, node #${index}`;
  if (typeof node.name !== 'string') {
    throw new TypeError(`${where}: name must be a string`);
  }
  if (!Number.isFinite(node.start) || !Number.isFinite(node.end)) {
    throw new RangeError(`${where} "${node.name}": start and end must be finite numbers`);
  }
  if (node.end < node.start) {
    throw new RangeError(`${where} "${node.name}": end (${node.end}) is before start (${node.start})`);
  }
}
