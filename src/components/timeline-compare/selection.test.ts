import { describe, expect, it } from 'vitest';
import { DEFAULT_SELECTION, setMode, swapGroups, toggleRuns } from './selection.ts';

describe('setMode', () => {
  it('initializes B from A when entering Group vs group', () => {
    const next = setMode({ ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, 'groups');
    expect(next).toMatchObject({ mode: 'groups', groupB: ['a', 'b'] });
  });

  it('keeps an existing B', () => {
    expect(setMode({ ...DEFAULT_SELECTION, groupA: ['a'], groupB: ['c'] }, 'groups').groupB).toEqual(['c']);
  });
});

describe('swapGroups', () => {
  it('exchanges A and B', () => {
    expect(swapGroups({ ...DEFAULT_SELECTION, groupA: ['a'], groupB: ['b'] })).toMatchObject({ groupA: ['b'], groupB: ['a'] });
  });
});

describe('toggleRuns', () => {
  it('adds without duplicates and removes', () => {
    expect(toggleRuns(['a'], ['a', 'b'], true)).toEqual(['a', 'b']);
    expect(toggleRuns(['a', 'b', 'c'], ['b'], false)).toEqual(['a', 'c']);
  });
});
