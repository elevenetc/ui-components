import { escapeHtml } from '../../shared/html.ts';
import type { GraphLayout, PlacedEdge, PlacedGroup, PlacedNode } from './model.ts';
import { pathData, withArrow, type Point } from './routing.ts';

const CORNER_RADIUS = 6;
const ARROW_LENGTH = 7;
const ARROW_WIDTH = 7;

// Painter's order: muted edges below, highlighted ones on top
const EDGE_ORDER: Record<string, number> = { muted: 0, default: 1, success: 2, error: 3 };

/**
 * Pure layout -> HTML string. Edges are SVG under the nodes; labels and nodes are HTML, so text stays crisp and
 * themeable. Coordinates are CSS px; zoom scales the whole canvas.
 */
export function renderGraphHtml(layout: GraphLayout): string {
  const { width, height } = layout;
  const edges = [...layout.edges].sort((a, b) => edgeOrder(a) - edgeOrder(b));
  return (
    `<div data-canvas style="width:${width}px;height:${height}px">` +
    `<svg data-edges width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">` +
    edges.map(renderEdge).join('') +
    `</svg>` +
    `<div data-edge-labels aria-hidden="true">${edges.map(renderEdgeLabel).join('')}</div>` +
    layout.groups.map((group) => renderGroup(group, layout.metrics.titleHeight)).join('') +
    `</div>`
  );
}

function edgeOrder(edge: PlacedEdge): number {
  return EDGE_ORDER[edge.state ?? 'default'] ?? 1;
}

function stateAttribute(state: string | undefined): string {
  return state === undefined ? '' : ` data-state="${state}"`;
}

function renderEdge(edge: PlacedEdge): string {
  const { line, head } = withArrow(edge.points, ARROW_LENGTH, ARROW_WIDTH);
  return (
    `<g data-edge="${escapeHtml(edge.id)}"${stateAttribute(edge.state)}${edge.style === 'dashed' ? ' data-dashed' : ''}>` +
    `<path data-line d="${pathData(line, CORNER_RADIUS)}"/>` +
    `<path data-arrow d="${polygon(head)}"/>` +
    `</g>`
  );
}

function polygon(points: readonly Point[]): string {
  return `${pathData(points, 0)}Z`;
}

function renderEdgeLabel(edge: PlacedEdge): string {
  if (edge.label === undefined || edge.label === '') return '';
  const { x, y, align } = edge.labelAnchor;
  return (
    `<span data-edge-label="${escapeHtml(edge.id)}" data-align="${align}"${stateAttribute(edge.state)} style="left:${x}px;top:${y}px">` +
    `${escapeHtml(edge.label)}</span>`
  );
}

function renderGroup(group: PlacedGroup, titleHeight: number): string {
  const title = group.title === undefined ? '' : escapeHtml(group.title);
  const titleHtml =
    group.titleAt === undefined
      ? ''
      : `<div data-group-title aria-hidden="true" style="left:${group.titleAt.x}px;top:${group.titleAt.y}px;height:${titleHeight}px">${title}</div>`;
  return (
    `<section data-group="${escapeHtml(group.id)}"${group.muted ? ' data-muted' : ''}` +
    `${group.title === undefined ? '' : ` aria-label="${title}"`}>` +
    titleHtml +
    `<ul data-nodes role="list">${group.nodes.map(renderNode).join('')}</ul>` +
    `</section>`
  );
}

function renderNode(node: PlacedNode): string {
  const { x, y, width, height } = node.rect;
  const label = escapeHtml(node.label);
  const badge =
    node.badge === undefined
      ? ''
      : `<span data-badge${node.badge.color === undefined ? '' : ` style="--graph-badge-bg:${escapeHtml(node.badge.color)}"`}>` +
        `${escapeHtml(node.badge.text)}</span>`;
  const color = node.color === undefined ? '' : `;--node-color:${escapeHtml(node.color)}`;
  // Always rendered, so switching to the heat-map is a CSS-only change
  const heat = node.heat === undefined ? '' : `;--heat:${Math.round(node.heat * 1000) / 1000}`;
  return (
    `<li data-node="${escapeHtml(node.id)}"${stateAttribute(node.state)}` +
    `${node.color === undefined ? '' : ' data-colored'}${node.heat === undefined ? '' : ' data-heat'} ` +
    `title="${escapeHtml(node.tooltip ?? node.label)}" ` +
    `style="left:${x}px;top:${y}px;width:${width}px;height:${height}px${color}${heat}">` +
    `<span data-label>${label}</span>${badge}` +
    `</li>`
  );
}
