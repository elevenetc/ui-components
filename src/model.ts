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

export interface TimelineLayout {
  span: number;
  items: readonly TimelineItem[];
}

export function layoutTimeline(nodes: readonly TimelineNode[]): TimelineLayout {
  nodes.forEach(assertValidNode);
  if (nodes.length === 0) return { span: 1, items: [] };

  const sorted = [...nodes].sort((a, b) => a.start - b.start || a.end - b.end);
  const min = sorted[0]!.start;
  const max = sorted.reduce((acc, node) => Math.max(acc, node.end), min);

  return {
    // A zero span would divide by zero in CSS calc()
    span: max - min || 1,
    items: sorted.map(({ name, start, end }) => ({ name, start: start - min, end: end - min })),
  };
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
