import { describe, expect, it } from 'vitest';
import { layoutGraph } from './model.ts';
import { isClick, nodeInLayout, toggleNode } from './selection.ts';

const layout = layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, nodes: ['a', 'b'] }] });

describe('graph selection', () => {
  it('selects a clicked node and unselects it on a second click', () => {
    expect(toggleNode(null, 'a')).toBe('a');
    expect(toggleNode('a', 'b')).toBe('b');
    expect(toggleNode('a', 'a')).toBeNull();
  });

  it('keeps the selection only while the node exists', () => {
    expect(nodeInLayout('b', layout)).toBe('b');
    expect(nodeInLayout('gone', layout)).toBeNull();
    expect(nodeInLayout(null, layout)).toBeNull();
  });

  it('tells a click from a pan by the distance moved', () => {
    expect(isClick({ x: 0, y: 0 }, { x: 3, y: 2 })).toBe(true);
    expect(isClick({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe(false);
  });
});
