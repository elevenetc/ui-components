export interface TimelineNode {
  name: string;
  start: number;
  end: number;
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
  end: number;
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
  tracks: readonly TrackLayout[];
}

/** Arranges tracks on a shared time axis. A single timeline is a composite with one track. */
export function composeTimeline(tracks: readonly TimelineTrack[]): TimelineLayout {
  tracks.forEach((track, trackIndex) => {
    assertValidColor(track.color, trackIndex);
    track.nodes.forEach((node, index) => assertValidNode(node, trackIndex, index));
  });

  const all = tracks.flatMap((track) => track.nodes);
  if (all.length === 0) {
    return { origin: 0, span: 1, tracks: tracks.map(({ label, subtitle, color }) => ({ label, subtitle, color, items: [] })) };
  }

  const origin = all.reduce((acc, node) => Math.min(acc, node.start), Number.POSITIVE_INFINITY);
  const max = all.reduce((acc, node) => Math.max(acc, node.end), origin);
  const trackLayouts = tracks.map(({ label, subtitle, color, nodes }) => ({
    label,
    subtitle,
    color,
    items: [...nodes]
      .map(({ name, start, end }, index) => ({ name, index, start: start - origin, end: end - origin }))
      .sort((a, b) => a.start - b.start || a.end - b.end),
  }));

  return {
    origin,
    // A zero span would divide by zero in CSS calc()
    span: max - origin || 1,
    tracks: trackLayouts,
  };
}

// Goes into an inline style: anything that could end the declaration would leak into other properties
function assertValidColor(color: string | undefined, trackIndex: number): void {
  if (color === undefined) return;
  if (typeof color !== 'string' || color.trim() === '' || /[;{}]/.test(color)) {
    throw new TypeError(`Track #${trackIndex}: color must be a CSS colour string, got ${JSON.stringify(color)}`);
  }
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
