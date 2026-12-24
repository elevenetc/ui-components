import { describe, expect, it } from 'vitest';
import { maxZoomFor, MAX_CONTENT_PX } from './axisZoom.ts';

describe('maxZoomFor', () => {
  it('returns the largest power of two that keeps content under the cap', () => {
    const zoom = maxZoomFor(1000);
    expect(zoom).toBe(4096);
    expect(zoom * 1000).toBeLessThanOrEqual(MAX_CONTENT_PX);
    expect(zoom * 2 * 1000).toBeGreaterThan(MAX_CONTENT_PX);
  });

  it('never goes below 1', () => {
    expect(maxZoomFor(0)).toBe(1);
    expect(maxZoomFor(MAX_CONTENT_PX * 2)).toBe(1);
  });
});
