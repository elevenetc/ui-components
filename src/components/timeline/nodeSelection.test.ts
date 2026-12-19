import { describe, expect, it } from 'vitest';
import { assertValidNodeRef, nodeInTracks, sameNode, toggleNode } from './nodeSelection.ts';

const tracks = [
  { nodes: [{ name: 'a', start: 0, end: 1 }, { name: 'b', start: 1, end: 2 }] },
  { nodes: [{ name: 'c', start: 0, end: 3 }] },
];

describe('sameNode', () => {
  it('compares by track and index', () => {
    expect(sameNode({ track: 0, index: 1 }, { track: 0, index: 1 })).toBe(true);
    expect(sameNode({ track: 0, index: 1 }, { track: 1, index: 1 })).toBe(false);
    expect(sameNode({ track: 0, index: 1 }, null)).toBe(false);
    expect(sameNode(null, null)).toBe(true);
  });
});

describe('toggleNode', () => {
  it('selects a node when nothing is selected', () => {
    expect(toggleNode(null, { track: 0, index: 1 })).toEqual({ track: 0, index: 1 });
  });

  it('moves the selection to another node', () => {
    expect(toggleNode({ track: 0, index: 1 }, { track: 1, index: 0 })).toEqual({ track: 1, index: 0 });
  });

  it('unselects the selected node', () => {
    expect(toggleNode({ track: 0, index: 1 }, { track: 0, index: 1 })).toBeNull();
  });
});

describe('nodeInTracks', () => {
  it('keeps a position that still exists', () => {
    const ref = { track: 0, index: 1 };
    expect(nodeInTracks(ref, tracks)).toBe(ref);
  });

  it('drops a position that is gone', () => {
    expect(nodeInTracks({ track: 1, index: 1 }, tracks)).toBeNull();
    expect(nodeInTracks({ track: 2, index: 0 }, tracks)).toBeNull();
    expect(nodeInTracks({ track: 0, index: -1 }, tracks)).toBeNull();
    expect(nodeInTracks(null, tracks)).toBeNull();
  });
});

describe('assertValidNodeRef', () => {
  it('accepts existing positions and null', () => {
    expect(() => assertValidNodeRef({ track: 1, index: 0 }, tracks)).not.toThrow();
    expect(() => assertValidNodeRef(null, tracks)).not.toThrow();
  });

  it('rejects missing or non-integer positions', () => {
    expect(() => assertValidNodeRef({ track: 1, index: 1 }, tracks)).toThrow(RangeError);
    expect(() => assertValidNodeRef({ track: 0, index: 0.5 }, tracks)).toThrow(RangeError);
    expect(() => assertValidNodeRef({ track: -1, index: 0 }, tracks)).toThrow(RangeError);
  });
});
