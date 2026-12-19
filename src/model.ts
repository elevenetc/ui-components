export interface TimelineNode {
  name: string;
  start: number;
  end: number;
}

export interface TimelineItem {
  name: string;
  /** Offset from the earliest start, so CSS never sees large absolute values (e.g. epoch ms). */
  start: number;
  end: number;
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
  /** Earliest start in the input's units; `origin + offset` is the absolute time. */
  origin: number;
  span: number;
  items: readonly TimelineItem[];
  ticks: readonly TimelineTick[];
}

export function layoutTimeline(nodes: readonly TimelineNode[]): TimelineLayout {
  nodes.forEach(assertValidNode);
  if (nodes.length === 0) return { origin: 0, span: 1, items: [], ticks: [] };

  const sorted = [...nodes].sort((a, b) => a.start - b.start || a.end - b.end);
  const origin = sorted[0]!.start;
  const max = sorted.reduce((acc, node) => Math.max(acc, node.end), origin);
  const items = sorted.map(({ name, start, end }) => ({ name, start: start - origin, end: end - origin }));

  return {
    origin,
    // A zero span would divide by zero in CSS calc()
    span: max - origin || 1,
    items,
    ticks: buildTicks(items),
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

function assertValidNode(node: TimelineNode, index: number): void {
  if (typeof node.name !== 'string') {
    throw new TypeError(`Timeline node #${index}: name must be a string`);
  }
  if (!Number.isFinite(node.start) || !Number.isFinite(node.end)) {
    throw new RangeError(`Timeline node #${index} "${node.name}": start and end must be finite numbers`);
  }
  if (node.end < node.start) {
    throw new RangeError(`Timeline node #${index} "${node.name}": end (${node.end}) is before start (${node.start})`);
  }
}
