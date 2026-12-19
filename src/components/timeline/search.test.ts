import { describe, expect, it } from 'vitest';
import { matchNodes, normalizeQuery } from './search.ts';

const tracks = [
  { nodes: [{ name: 'Compile', start: 0, end: 1 }, { name: 'lint', start: 1, end: 2 }] },
  { nodes: [{ name: 'unit tests', start: 0, end: 3 }, { name: 'compile-tests', start: 3, end: 4 }] },
];

describe('normalizeQuery', () => {
  it('trims and lowercases', () => {
    expect(normalizeQuery('  ComPile ')).toBe('compile');
    expect(normalizeQuery('   ')).toBe('');
  });
});

describe('matchNodes', () => {
  it('matches substrings case-insensitively across tracks', () => {
    expect(matchNodes(tracks, 'COMP')).toEqual([
      { track: 0, index: 0 },
      { track: 1, index: 1 },
    ]);
  });

  it('matches inner text with spaces', () => {
    expect(matchNodes(tracks, 'it te')).toEqual([{ track: 1, index: 0 }]);
  });

  it('matches nothing for an empty or blank query', () => {
    expect(matchNodes(tracks, '')).toEqual([]);
    expect(matchNodes(tracks, '  ')).toEqual([]);
  });

  it('returns no matches when nothing contains the query', () => {
    expect(matchNodes(tracks, 'deploy')).toEqual([]);
  });
});
