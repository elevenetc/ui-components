import { describe, expect, it } from 'vitest';
import { isSort, trackDuration, trackOrder } from './sort.ts';

const track = (...ranges: [number, number][]) => ({
  nodes: ranges.map(([start, end], index) => ({ name: `n${index}`, start, end })),
});

describe('trackDuration', () => {
  it('sums node durations', () => {
    expect(trackDuration(track([0, 10], [20, 25]).nodes)).toBe(15);
  });

  it('counts overlapping nodes separately', () => {
    expect(trackDuration(track([0, 10], [5, 15]).nodes)).toBe(20);
  });

  it('runs open nodes up to the given latest time', () => {
    expect(trackDuration([{ start: 0, end: 10 }, { start: 5 }], 30)).toBe(35);
  });

  it('runs a followed open node up to the next node', () => {
    expect(trackDuration([{ start: 0 }, { start: 4, end: 6 }], 30)).toBe(6);
  });

  it('is 0 for an empty track', () => {
    expect(trackDuration([])).toBe(0);
  });
});

describe('trackOrder', () => {
  const tracks = [track([0, 100]), track([0, 10], [20, 30]), track(), track([50, 55])];

  it('keeps the input order when sorted by time', () => {
    expect(trackOrder(tracks, 'time')).toEqual([0, 1, 2, 3]);
  });

  it('puts the shortest total duration on top when sorted by duration', () => {
    expect(trackOrder(tracks, 'duration')).toEqual([2, 3, 1, 0]);
  });

  it('keeps the input order on ties', () => {
    expect(trackOrder([track([0, 5]), track([10, 15]), track([0, 1])], 'duration')).toEqual([2, 0, 1]);
  });

  it('runs open nodes up to the latest time across all tracks', () => {
    const tracks = [{ nodes: [{ name: 'open', start: 90 }] }, track([0, 5]), track([0, 100])];
    expect(trackOrder(tracks, 'duration')).toEqual([1, 0, 2]);
  });

  it('handles no tracks', () => {
    expect(trackOrder([], 'duration')).toEqual([]);
  });
});

describe('isSort', () => {
  it('accepts known modes only', () => {
    expect(isSort('time')).toBe(true);
    expect(isSort('duration')).toBe(true);
    expect(isSort('name')).toBe(false);
    expect(isSort(undefined)).toBe(false);
  });
});
