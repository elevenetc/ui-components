import type { GraphData, GraphEdgeData, GraphNodeData, GraphSpec } from '../../src/components/graph/model.ts';
// Not the index: it pulls in the custom elements, which the Node test environment can't load
import { formatDuration } from '../../src/components/timeline/format.ts';
import type { TimelineTrack } from '../../src/components/timeline/model.ts';
import type { NodeRef } from '../../src/components/timeline/nodeSelection.ts';

/** One occurrence of a graph node in a run. */
export interface FlowEvent {
  node: string;
  start: number;
  end: number;
  error?: boolean;
  metadata?: Record<string, string>;
}

/** What the timeline currently points at; drives the graph overlay. */
export interface FlowFocus {
  /** Pinned time cursor: events that start later are not shown yet. */
  time: number | null;
  selected: string | null;
}

export const NO_FOCUS: FlowFocus = { time: null, selected: null };

export interface FlowTimeline {
  tracks: TimelineTrack[];
  /** Graph node id of every timeline node, `[track][index]`. */
  nodeIds: string[][];
}

function nodeEntries(spec: GraphSpec): { id: string; label: string; group: string }[] {
  return spec.groups.flatMap((group) =>
    group.nodes.map((node) =>
      typeof node === 'string'
        ? { id: node, label: node, group: group.id }
        : { id: node.id, label: node.label ?? node.id, group: group.id }
    )
  );
}

/** One track per graph group (in spec order), holding that group's events sorted by start. Groups without events are skipped. */
export function flowTimeline(spec: GraphSpec, events: readonly FlowEvent[], colors: Readonly<Record<string, string>> = {}): FlowTimeline {
  const nodes = new Map(nodeEntries(spec).map((entry) => [entry.id, entry]));
  for (const event of events) {
    if (!nodes.has(event.node)) throw new RangeError(`flow event: unknown node "${event.node}"`);
  }
  const tracks: TimelineTrack[] = [];
  const nodeIds: string[][] = [];
  for (const group of spec.groups) {
    const groupEvents = events.filter((event) => nodes.get(event.node)?.group === group.id).sort((a, b) => a.start - b.start);
    if (groupEvents.length === 0) continue;
    tracks.push({
      subtitle: group.title ?? group.id,
      color: colors[group.id],
      nodes: groupEvents.map((event) => ({
        name: nodes.get(event.node)!.label,
        start: event.start,
        end: event.end,
        metadata: event.metadata,
      })),
    });
    nodeIds.push(groupEvents.map((event) => event.node));
  }
  return { tracks, nodeIds };
}

export function nodeIdAt(timeline: FlowTimeline, ref: NodeRef | null): string | null {
  return ref === null ? null : (timeline.nodeIds[ref.track]?.[ref.index] ?? null);
}

function happened(event: FlowEvent, time: number | null): boolean {
  return time === null || event.start <= time;
}

function nodeData(event: FlowEvent, focus: FlowFocus, origin: number): GraphNodeData {
  const running = focus.time !== null && focus.time < event.end;
  const state =
    event.node === focus.selected
      ? 'info'
      : event.error
        ? 'error'
        : running
          ? 'warning'
          : 'success';
  const span = `${formatDuration(event.start - origin)} – ${formatDuration(event.end - origin)}`;
  return { state, tooltip: `${event.node}: ${span}${running ? ' (running)' : ''}` };
}

/**
 * Graph overlay for a run seen through the timeline focus. Nodes that happened are coloured, the rest are dimmed;
 * an edge between two events that happened is labelled with the wait between them (source end → target start).
 */
export function flowGraphData(spec: GraphSpec, events: readonly FlowEvent[], focus: FlowFocus = NO_FOCUS): GraphData {
  const origin = Math.min(...events.map((event) => event.start));
  const visible = new Map(events.filter((event) => happened(event, focus.time)).map((event) => [event.node, event]));
  const nodes = Object.fromEntries([...visible.values()].map((event) => [event.node, nodeData(event, focus, origin)]));
  const edges: Record<string, GraphEdgeData> = {};
  for (const edge of spec.edges ?? []) {
    const from = visible.get(edge.from);
    const to = visible.get(edge.to);
    if (!from || !to) continue;
    edges[edge.id ?? `${edge.from}->${edge.to}`] = {
      state: to.error ? 'error' : 'success',
      label: `wait ${formatDuration(Math.max(0, to.start - from.end))}`,
    };
  }
  return { missing: 'dim', nodes, edges };
}
