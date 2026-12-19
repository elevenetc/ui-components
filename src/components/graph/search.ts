import { normalizeQuery } from '../../shared/search.ts';
import type { GraphLayout } from './model.ts';

export interface GraphSearchMatches {
  /** Node ids whose label contains the query, in group then node order. */
  nodes: string[];
  /** Edge ids whose both ends match: the matched part of the flow stays connected. */
  edges: string[];
}

export const NO_MATCHES: GraphSearchMatches = { nodes: [], edges: [] };

/** Case-insensitive substring match on node labels (the id when no label is set). A blank query matches nothing. */
export function matchGraph(layout: GraphLayout, query: string): GraphSearchMatches {
  const needle = normalizeQuery(query);
  if (needle === '') return NO_MATCHES;
  const nodes = layout.groups.flatMap((group) =>
    group.nodes.filter((node) => node.label.toLocaleLowerCase().includes(needle)).map((node) => node.id)
  );
  const matched = new Set(nodes);
  const edges = layout.edges.filter((edge) => matched.has(edge.from) && matched.has(edge.to)).map((edge) => edge.id);
  return { nodes, edges };
}
