import { describe, expect, it } from 'vitest';
import { layoutTimeline } from './model.ts';
import { renderTimelineHtml } from './render.ts';

const example = [
  { name: 'foo', start: 0, end: 10 },
  { name: 'bar', start: 12, end: 14 },
  { name: 'hello', start: 16, end: 17 },
  { name: 'world', start: 18, end: 20 },
];

describe('layoutTimeline', () => {
  it('lays out the example relative to the earliest start', () => {
    expect(layoutTimeline(example)).toEqual({ span: 20, items: example });
  });

  it('sorts by start and normalizes large absolute values', () => {
    const base = 1_700_000_000_000;
    const layout = layoutTimeline([
      { name: 'b', start: base + 500, end: base + 1000 },
      { name: 'a', start: base, end: base + 100 },
    ]);
    expect(layout).toEqual({
      span: 1000,
      items: [
        { name: 'a', start: 0, end: 100 },
        { name: 'b', start: 500, end: 1000 },
      ],
    });
  });

  it('uses the latest end, not the end of the last-starting node', () => {
    const layout = layoutTimeline([
      { name: 'long', start: 0, end: 100 },
      { name: 'short', start: 10, end: 20 },
    ]);
    expect(layout.span).toBe(100);
  });

  it('never produces a zero span', () => {
    expect(layoutTimeline([]).span).toBe(1);
    expect(layoutTimeline([{ name: 'point', start: 5, end: 5 }]).span).toBe(1);
  });

  it('rejects invalid nodes', () => {
    expect(() => layoutTimeline([{ name: 'x', start: 5, end: 1 }])).toThrow(RangeError);
    expect(() => layoutTimeline([{ name: 'x', start: Number.NaN, end: 1 }])).toThrow(RangeError);
  });
});

describe('renderTimelineHtml', () => {
  it('renders one positioned node per item', () => {
    const html = renderTimelineHtml(layoutTimeline(example));
    expect(html).toContain('style="--span:20"');
    expect(html).toContain('style="--start:12;--end:14"');
    expect(html.match(/data-timeline-node/g)).toHaveLength(4);
  });

  it('escapes names', () => {
    const html = renderTimelineHtml(layoutTimeline([{ name: '<img onerror="x">', start: 0, end: 1 }]));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img onerror=&quot;x&quot;&gt;');
  });
});
