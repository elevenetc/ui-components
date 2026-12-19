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
  metadata?: Record<string, string>;
}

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

/**
 * One track per graph group (in spec order), holding that group's events sorted by start, in the group's colour.
 * Groups without events are skipped.
 */
export function flowTimeline(spec: GraphSpec, events: readonly FlowEvent[]): FlowTimeline {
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
      color: group.color,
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

/** Timeline position of a graph node's event; `null` when the node has no event. */
export function refOf(timeline: FlowTimeline, id: string | null): NodeRef | null {
  if (id === null) return null;
  for (const [track, ids] of timeline.nodeIds.entries()) {
    const index = ids.indexOf(id);
    if (index !== -1) return { track, index };
  }
  return null;
}

// No state for an event that happened, so it keeps its group colour like the timeline track. Events after the
// pinned time are muted but keep their duration, so the heat-map range matches the timeline's (all events)
function nodeData(event: FlowEvent, time: number | null, origin: number): GraphNodeData {
  const pending = time !== null && time < event.start;
  const running = time !== null && !pending && time < event.end;
  const span = `${formatDuration(event.start - origin)} – ${formatDuration(event.end - origin)}`;
  return {
    ...(pending ? { state: 'muted' } : {}),
    duration: event.end - event.start,
    tooltip: `${event.node}: ${span}${running ? ' (running)' : ''}`,
  };
}

/**
 * Graph overlay for a run, replayed up to a pinned time (`null`: the whole run). Events that happened keep their group
 * colour, later ones are muted and nodes without an event are dimmed. Every event carries its duration for the heat-map.
 * An edge between two events that happened is labelled with the wait between them (source end → target start).
 */
export function flowGraphData(spec: GraphSpec, events: readonly FlowEvent[], time: number | null = null): GraphData {
  const origin = Math.min(...events.map((event) => event.start));
  const nodes = Object.fromEntries(events.map((event) => [event.node, nodeData(event, time, origin)]));
  const happened = new Map(events.filter((event) => time === null || event.start <= time).map((event) => [event.node, event]));
  const edges: Record<string, GraphEdgeData> = {};
  for (const edge of spec.edges ?? []) {
    const from = happened.get(edge.from);
    const to = happened.get(edge.to);
    if (!from || !to) continue;
    edges[edge.id ?? `${edge.from}->${edge.to}`] = { label: `wait ${formatDuration(Math.max(0, to.start - from.end))}` };
  }
  return { missing: 'dim', nodes, edges };
}
