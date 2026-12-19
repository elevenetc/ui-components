import { describe, expect, it } from 'vitest';
import { layoutGraph } from './model.ts';
import { matchGraph } from './search.ts';

const layout = layoutGraph({
  groups: [
    { id: 'g', col: 0, row: 0, nodes: [{ id: 'a', label: 'Card declined' }, { id: 'b', label: 'card retried' }, 'charge'] },
    { id: 'h', col: 1, row: 0, nodes: ['card_other'] },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'charge' },
    { from: 'b', to: 'card_other', id: 'custom' },
  ],
});

describe('matchGraph', () => {
  it('matches labels case-insensitively and keeps edges between two matches', () => {
    expect(matchGraph(layout, '  CARD ')).toEqual({ nodes: ['a', 'b', 'card_other'], edges: ['a->b', 'custom'] });
  });

  it('matches the id when the node has no label', () => {
    expect(matchGraph(layout, 'harg')).toEqual({ nodes: ['charge'], edges: [] });
  });

  it('matches nothing for a blank query', () => {
    expect(matchGraph(layout, '   ')).toEqual({ nodes: [], edges: [] });
  });
});
