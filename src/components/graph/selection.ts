import type { GraphLayout } from './model.ts';

/** Click on a node: selects it, or unselects it when it is already selected. */
export function toggleNode(selected: string | null, clicked: string): string | null {
  return selected === clicked ? null : clicked;
}

export function hasNode(layout: GraphLayout, id: string): boolean {
  return layout.groups.some((group) => group.nodes.some((node) => node.id === id));
}

/** Keeps the selection across spec updates while the node still exists; otherwise drops it. */
export function nodeInLayout(id: string | null, layout: GraphLayout): string | null {
  return id !== null && hasNode(layout, id) ? id : null;
}

/** Movement (px) a press may make and still count as a click rather than a pan. */
export const CLICK_SLOP = 4;

export function isClick(down: { x: number; y: number }, up: { x: number; y: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= CLICK_SLOP;
}
