import { isSafeCssColor } from '../../shared/color.ts';
import { durationHeat, durationRangeOf } from '../../shared/highlight.ts';
import { edgeLabelAnchor, routeEdge, type EdgeLabelAnchor, type Point, type Rect } from './routing.ts';

export interface GraphBadge {
  text: string;
  /** Any CSS colour. Defaults to `--graph-badge-bg`. */
  color?: string;
}

export interface GraphNodeSpec {
  id: string;
  /** Defaults to the id. */
  label?: string;
  badge?: string | GraphBadge;
  /** CSS colour of the node fill, like a timeline track colour. Overrides the group colour; a state overrides both. */
  color?: string;
  /** Grid column relative to the group anchor. Defaults to the previous node's column. */
  col?: number;
  /** Grid row relative to the group anchor. Defaults to the row below the previous node. */
  row?: number;
}

export interface GraphGroupSpec {
  id: string;
  title?: string;
  /** Grid cell of the group anchor. Fractions are allowed. */
  col: number;
  row: number;
  /** CSS colour of every node in the group, unless the node sets its own. */
  color?: string;
  /** Renders the whole group dimmed, e.g. an alternative path. */
  muted?: boolean;
  /** Stacked top to bottom unless a node sets its own `col`/`row`. */
  nodes: readonly (string | GraphNodeSpec)[];
}

export type GraphEdgeStyle = 'solid' | 'dashed';

export interface GraphEdgeSpec {
  /** Key for `GraphData.edges`. Defaults to `"from->to"`. */
  id?: string;
  from: string;
  to: string;
  label?: string;
  style?: GraphEdgeStyle;
}

export interface GraphMetrics {
  nodeWidth: number;
  nodeHeight: number;
  /** Horizontal space between columns; edges bend in its middle. */
  colGap: number;
  /** Vertical space between rows; group titles sit in it, so keep it at least `titleHeight`. */
  rowGap: number;
  /** Space around the whole diagram, for badges and edge labels that stick out. */
  padding: number;
  titleHeight: number;
}

/** Static template: what the diagram looks like. Written once per graph type. */
export interface GraphSpec {
  groups: readonly GraphGroupSpec[];
  edges?: readonly GraphEdgeSpec[];
  metrics?: Partial<GraphMetrics>;
}

export const NODE_STATES = ['success', 'info', 'warning', 'error', 'muted'] as const;
export type GraphNodeState = (typeof NODE_STATES)[number];

export const EDGE_STATES = ['success', 'error', 'muted'] as const;
export type GraphEdgeState = (typeof EDGE_STATES)[number];

export interface GraphNodeData {
  state?: GraphNodeState;
  label?: string;
  badge?: string | GraphBadge;
  tooltip?: string;
  /** How long the step took, in any unit. Drives the heat-map highlight: shortest green, longest red. */
  duration?: number;
}

export interface GraphEdgeData {
  state?: GraphEdgeState;
  label?: string;
}

/** Runtime overlay: what happened in one run. Keyed by node and edge id; unknown ids are ignored. */
export interface GraphData {
  nodes?: Readonly<Record<string, GraphNodeData>>;
  edges?: Readonly<Record<string, GraphEdgeData>>;
  /** `dim` mutes nodes that have no entry in `nodes`, showing the path that was not taken. Default `show`. */
  missing?: 'show' | 'dim';
}

export interface PlacedNode {
  id: string;
  label: string;
  badge?: GraphBadge;
  tooltip?: string;
  state?: GraphNodeState;
  color?: string;
  /** 0 (shortest) to 1 (longest) among nodes with a `duration`; absent without one. */
  heat?: number;
  rect: Rect;
}

export interface PlacedGroup {
  id: string;
  title?: string;
  muted: boolean;
  /** Top-left of the title box, `titleHeight` above the group's top node. */
  titleAt?: Point;
  nodes: readonly PlacedNode[];
}

export interface PlacedEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style: GraphEdgeStyle;
  state?: GraphEdgeState;
  points: readonly Point[];
  labelAnchor: EdgeLabelAnchor;
}

export interface GraphLayout {
  width: number;
  height: number;
  metrics: GraphMetrics;
  groups: readonly PlacedGroup[];
  edges: readonly PlacedEdge[];
}

export const DEFAULT_METRICS: GraphMetrics = {
  nodeWidth: 180,
  nodeHeight: 44,
  colGap: 80,
  rowGap: 32,
  padding: 24,
  titleHeight: 28,
};

/** Places nodes on the grid, routes edges and normalizes coordinates so the diagram starts at `padding`. */
export function layoutGraph(spec: GraphSpec): GraphLayout {
  const metrics = resolveMetrics(spec.metrics);
  const groups = placeGroups(spec.groups, metrics);
  const rects = new Map(groups.flatMap((group) => group.nodes.map((node) => [node.id, node.rect] as const)));
  assertNoOverlaps(groups);

  const edgeIds = new Set<string>();
  const edges = (spec.edges ?? []).map((edge, index): PlacedEdge => {
    const where = `Edge #${index}`;
    if (typeof edge.from !== 'string' || typeof edge.to !== 'string') {
      throw new TypeError(`${where}: from and to must be strings`);
    }
    const source = rects.get(edge.from);
    const target = rects.get(edge.to);
    if (source === undefined) throw new RangeError(`${where}: unknown node "${edge.from}" in from`);
    if (target === undefined) throw new RangeError(`${where}: unknown node "${edge.to}" in to`);
    if (edge.from === edge.to) throw new RangeError(`${where}: self-loops are not supported ("${edge.from}")`);
    if (edge.label !== undefined && typeof edge.label !== 'string') {
      throw new TypeError(`${where} "${edge.from}->${edge.to}": label must be a string`);
    }
    if (edge.style !== undefined && edge.style !== 'solid' && edge.style !== 'dashed') {
      throw new RangeError(`${where} "${edge.from}->${edge.to}": style must be "solid" or "dashed"`);
    }
    const id = edge.id ?? `${edge.from}->${edge.to}`;
    if (edgeIds.has(id)) throw new RangeError(`${where}: duplicate edge id "${id}"`);
    edgeIds.add(id);
    const points = routeEdge(source, target, metrics.colGap / 2);
    return {
      id,
      from: edge.from,
      to: edge.to,
      label: edge.label,
      style: edge.style ?? 'solid',
      points,
      labelAnchor: edgeLabelAnchor(points),
    };
  });

  return normalize({ width: 0, height: 0, metrics, groups, edges });
}

/** Merges one run's data into the layout. Muted nodes mute their edges unless an edge has its own state. */
export function applyGraphData(layout: GraphLayout, data: GraphData = {}): GraphLayout {
  assertValidData(data);
  const nodeData = data.nodes ?? {};
  const edgeData = data.edges ?? {};
  const muted = new Set<string>();
  // Only nodes of this layout count, so data for unknown ids can't stretch the range
  const known = new Set(layout.groups.flatMap((group) => group.nodes.map((node) => node.id)));
  const durations = Object.entries(nodeData).flatMap(([id, entry]) =>
    known.has(id) && entry.duration !== undefined ? [entry.duration] : []
  );
  const range = durationRangeOf(durations);

  const groups = layout.groups.map((group) => ({
    ...group,
    nodes: group.nodes.map((node): PlacedNode => {
      const entry = Object.hasOwn(nodeData, node.id) ? nodeData[node.id] : undefined;
      const missing = entry === undefined && data.missing === 'dim';
      const state = group.muted || missing ? 'muted' : (entry?.state ?? node.state);
      if (state === 'muted') muted.add(node.id);
      return {
        ...node,
        label: entry?.label ?? node.label,
        badge: entry?.badge === undefined ? node.badge : toBadge(entry.badge),
        tooltip: entry?.tooltip ?? node.tooltip,
        state,
        heat: entry?.duration === undefined || range === null ? undefined : durationHeat(entry.duration, range),
      };
    }),
  }));

  const edges = layout.edges.map((edge): PlacedEdge => {
    const entry = Object.hasOwn(edgeData, edge.id) ? edgeData[edge.id] : undefined;
    const endpointMuted = muted.has(edge.from) || muted.has(edge.to);
    return {
      ...edge,
      label: entry?.label ?? edge.label,
      state: entry?.state ?? (endpointMuted ? 'muted' : edge.state),
    };
  });

  return { ...layout, groups, edges };
}

function resolveMetrics(overrides: Partial<GraphMetrics> = {}): GraphMetrics {
  const metrics = { ...DEFAULT_METRICS, ...overrides };
  (Object.keys(DEFAULT_METRICS) as (keyof GraphMetrics)[]).forEach((key) => {
    if (!Number.isFinite(metrics[key]) || metrics[key] < 0) {
      throw new RangeError(`Metrics: ${key} must be a non-negative finite number`);
    }
  });
  return metrics;
}

function placeGroups(groups: readonly GraphGroupSpec[], metrics: GraphMetrics): PlacedGroup[] {
  const { nodeWidth, nodeHeight, colGap, rowGap, titleHeight } = metrics;
  const groupIds = new Set<string>();
  const nodeIds = new Set<string>();

  return groups.map((group, groupIndex) => {
    const where = `Group #${groupIndex}`;
    if (typeof group.id !== 'string' || group.id === '') throw new TypeError(`${where}: id must be a non-empty string`);
    if (groupIds.has(group.id)) throw new RangeError(`${where}: duplicate group id "${group.id}"`);
    groupIds.add(group.id);
    if (!Number.isFinite(group.col) || !Number.isFinite(group.row)) {
      throw new RangeError(`${where} "${group.id}": col and row must be finite numbers`);
    }
    if (group.title !== undefined && typeof group.title !== 'string') {
      throw new TypeError(`${where} "${group.id}": title must be a string`);
    }
    if (group.color !== undefined && !isSafeCssColor(group.color)) {
      throw new TypeError(`${where} "${group.id}": color must be a CSS colour string, got ${JSON.stringify(group.color)}`);
    }
    if (!Array.isArray(group.nodes)) throw new TypeError(`${where} "${group.id}": nodes must be an array`);

    let previous = { col: 0, row: -1 };
    const nodes = group.nodes.map((raw, index): PlacedNode => {
      const node = typeof raw === 'string' ? { id: raw } : raw;
      const nodeWhere = `${where} "${group.id}", node #${index}`;
      assertValidNodeSpec(node, nodeWhere);
      if (nodeIds.has(node.id)) throw new RangeError(`${nodeWhere}: duplicate node id "${node.id}"`);
      nodeIds.add(node.id);

      const cell = { col: node.col ?? previous.col, row: node.row ?? previous.row + 1 };
      previous = cell;
      return {
        id: node.id,
        label: node.label ?? node.id,
        badge: node.badge === undefined ? undefined : toBadge(node.badge),
        color: node.color ?? group.color,
        rect: {
          x: (group.col + cell.col) * (nodeWidth + colGap),
          y: (group.row + cell.row) * (nodeHeight + rowGap),
          width: nodeWidth,
          height: nodeHeight,
        },
      };
    });

    const titleAt =
      group.title === undefined || nodes.length === 0
        ? undefined
        : {
            x: Math.min(...nodes.map((node) => node.rect.x)),
            y: Math.min(...nodes.map((node) => node.rect.y)) - titleHeight,
          };
    return { id: group.id, title: group.title, muted: group.muted === true, titleAt, nodes };
  });
}

function assertValidNodeSpec(node: GraphNodeSpec, where: string): void {
  if (node === null || typeof node !== 'object') throw new TypeError(`${where}: must be a string or an object`);
  if (typeof node.id !== 'string' || node.id === '') throw new TypeError(`${where}: id must be a non-empty string`);
  if (node.label !== undefined && typeof node.label !== 'string') {
    throw new TypeError(`${where} "${node.id}": label must be a string`);
  }
  if ((node.col !== undefined && !Number.isFinite(node.col)) || (node.row !== undefined && !Number.isFinite(node.row))) {
    throw new RangeError(`${where} "${node.id}": col and row must be finite numbers`);
  }
  if (node.badge !== undefined) assertValidBadge(node.badge, `${where} "${node.id}"`);
  if (node.color !== undefined && !isSafeCssColor(node.color)) {
    throw new TypeError(`${where} "${node.id}": color must be a CSS colour string, got ${JSON.stringify(node.color)}`);
  }
}

function assertValidBadge(badge: string | GraphBadge, where: string): void {
  if (typeof badge === 'string') return;
  if (badge === null || typeof badge !== 'object' || typeof badge.text !== 'string') {
    throw new TypeError(`${where}: badge must be a string or { text, color? }`);
  }
  if (badge.color !== undefined && typeof badge.color !== 'string') {
    throw new TypeError(`${where}: badge color must be a string`);
  }
}

function toBadge(badge: string | GraphBadge): GraphBadge {
  return typeof badge === 'string' ? { text: badge } : badge;
}

// Configs are written by hand; a node stacked onto another is almost always a mistake worth naming
function assertNoOverlaps(groups: readonly PlacedGroup[]): void {
  const nodes = groups.flatMap((group) => group.nodes.map((node) => ({ group: group.id, node })));
  nodes.forEach((a, i) => {
    nodes.slice(i + 1).forEach((b) => {
      if (overlaps(a.node.rect, b.node.rect)) {
        throw new RangeError(
          `Node "${b.node.id}" (group "${b.group}") overlaps node "${a.node.id}" (group "${a.group}")`
        );
      }
    });
  });
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function normalize(layout: GraphLayout): GraphLayout {
  const { padding, titleHeight } = layout.metrics;
  const points = [
    ...layout.groups.flatMap((group) => [
      ...group.nodes.flatMap(({ rect }) => [
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.width, y: rect.y + rect.height },
      ]),
      ...(group.titleAt === undefined ? [] : [group.titleAt]),
    ]),
    ...layout.edges.flatMap((edge) => edge.points),
  ];
  if (points.length === 0) return { ...layout, width: 2 * padding, height: 2 * padding };

  const minX = Math.min(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxX = Math.max(...points.map((point) => point.x));
  // A title is a box below its anchor, not a point
  const maxY = Math.max(...points.map((point) => point.y), ...layout.groups.map((g) => (g.titleAt?.y ?? 0) + titleHeight));
  const dx = padding - minX;
  const dy = padding - minY;
  const move = (point: Point): Point => ({ x: point.x + dx, y: point.y + dy });

  return {
    ...layout,
    width: maxX - minX + 2 * padding,
    height: maxY - minY + 2 * padding,
    groups: layout.groups.map((group) => ({
      ...group,
      titleAt: group.titleAt === undefined ? undefined : move(group.titleAt),
      nodes: group.nodes.map((node) => ({ ...node, rect: { ...node.rect, ...move(node.rect) } })),
    })),
    edges: layout.edges.map((edge) => ({
      ...edge,
      points: edge.points.map(move),
      labelAnchor: { ...edge.labelAnchor, ...move(edge.labelAnchor) },
    })),
  };
}

function assertValidData(data: GraphData): void {
  if (data.missing !== undefined && data.missing !== 'show' && data.missing !== 'dim') {
    throw new RangeError(`Data: missing must be "show" or "dim"`);
  }
  Object.entries(data.nodes ?? {}).forEach(([id, node]) => {
    const where = `Data node "${id}"`;
    if (node === null || typeof node !== 'object') throw new TypeError(`${where}: must be an object`);
    if (node.state !== undefined && !(NODE_STATES as readonly string[]).includes(node.state)) {
      throw new RangeError(`${where}: state must be one of ${NODE_STATES.join(', ')}`);
    }
    if (node.label !== undefined && typeof node.label !== 'string') throw new TypeError(`${where}: label must be a string`);
    if (node.duration !== undefined && !(Number.isFinite(node.duration) && node.duration >= 0)) {
      throw new RangeError(`${where}: duration must be a non-negative finite number`);
    }
    if (node.tooltip !== undefined && typeof node.tooltip !== 'string') {
      throw new TypeError(`${where}: tooltip must be a string`);
    }
    if (node.badge !== undefined) assertValidBadge(node.badge, where);
  });
  Object.entries(data.edges ?? {}).forEach(([id, edge]) => {
    const where = `Data edge "${id}"`;
    if (edge === null || typeof edge !== 'object') throw new TypeError(`${where}: must be an object`);
    if (edge.state !== undefined && !(EDGE_STATES as readonly string[]).includes(edge.state)) {
      throw new RangeError(`${where}: state must be one of ${EDGE_STATES.join(', ')}`);
    }
    if (edge.label !== undefined && typeof edge.label !== 'string') throw new TypeError(`${where}: label must be a string`);
  });
}
