import { describe, expect, it } from 'vitest';
import { formatDuration } from './format.ts';

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [1, '0:01'],
    [10, '0:10'],
    [82, '1:22'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [2.25, '0:02.25'],
    [0.1 + 0.2, '0:00.3'],
    [59.9999, '1:00'],
  ])('%s -> %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});
