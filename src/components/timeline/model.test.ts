import { describe, expect, it } from 'vitest';
import { composeTimeline, type TimelineNode } from './model.ts';
import { renderTimelineHtml } from './render.ts';

const single = (nodes: readonly TimelineNode[]) => composeTimeline([{ nodes }]);

const example = [
  { name: 'foo', start: 0, end: 10 },
  { name: 'bar', start: 12, end: 14 },
  { name: 'hello', start: 16, end: 17 },
  { name: 'world', start: 18, end: 20 },
];

describe('composeTimeline: single track', () => {
  it('lays out the example relative to the earliest start', () => {
    const layout = single(example);
    expect(layout.origin).toBe(0);
    expect(layout.span).toBe(20);
    expect(layout.tracks[0]!.items).toEqual(example);
  });

  it('sorts by start and normalizes large absolute values', () => {
    const base = 1_700_000_000_000;
    const layout = single([
      { name: 'b', start: base + 500, end: base + 1000 },
      { name: 'a', start: base, end: base + 100 },
    ]);
    expect(layout.origin).toBe(base);
    expect(layout.span).toBe(1000);
    expect(layout.tracks[0]!.items).toEqual([
      { name: 'a', start: 0, end: 100 },
      { name: 'b', start: 500, end: 1000 },
    ]);
  });

  it('uses the latest end, not the end of the last-starting node', () => {
    const layout = single([
      { name: 'long', start: 0, end: 100 },
      { name: 'short', start: 10, end: 20 },
    ]);
    expect(layout.span).toBe(100);
  });

  it('never produces a zero span', () => {
    expect(single([]).span).toBe(1);
    expect(single([{ name: 'point', start: 5, end: 5 }]).span).toBe(1);
  });

  it('builds one tick per unique boundary, labels pointing into their node', () => {
    expect(single(example).ticks).toEqual([
      { at: 0, kind: 'start' },
      { at: 10, kind: 'end' },
      { at: 12, kind: 'start' },
      { at: 14, kind: 'end' },
      { at: 16, kind: 'start' },
      { at: 17, kind: 'end' },
      { at: 18, kind: 'start' },
      { at: 20, kind: 'end' },
    ]);
  });

  it('merges a shared boundary into one start tick', () => {
    const { ticks } = single([
      { name: 'a', start: 0, end: 5 },
      { name: 'b', start: 5, end: 9 },
    ]);
    expect(ticks).toEqual([
      { at: 0, kind: 'start' },
      { at: 5, kind: 'start' },
      { at: 9, kind: 'end' },
    ]);
  });

  it('keeps the first tick pointing right and the last pointing left', () => {
    expect(single([{ name: 'point', start: 3, end: 3 }]).ticks).toEqual([{ at: 0, kind: 'start' }]);
    const { ticks } = single([
      { name: 'range', start: 0, end: 10 },
      { name: 'end-point', start: 10, end: 10 },
    ]);
    expect(ticks.at(-1)).toEqual({ at: 10, kind: 'end' });
  });

  it('rejects invalid nodes', () => {
    expect(() => single([{ name: 'x', start: 5, end: 1 }])).toThrow(RangeError);
    expect(() => single([{ name: 'x', start: Number.NaN, end: 1 }])).toThrow(RangeError);
  });
});

describe('composeTimeline: multiple tracks', () => {
  const tracks = [
    { label: 'build', nodes: [{ name: 'compile', start: 100, end: 110 }] },
    { label: 'test', nodes: [{ name: 'unit', start: 105, end: 130 }] },
    { label: 'empty', nodes: [] },
  ];

  it('shares origin and span across tracks', () => {
    const layout = composeTimeline(tracks);
    expect(layout.origin).toBe(100);
    expect(layout.span).toBe(30);
    expect(layout.tracks).toEqual([
      { label: 'build', items: [{ name: 'compile', start: 0, end: 10 }] },
      { label: 'test', items: [{ name: 'unit', start: 5, end: 30 }] },
      { label: 'empty', items: [] },
    ]);
  });

  it('builds one ruler from the boundaries of every track', () => {
    expect(composeTimeline(tracks).ticks).toEqual([
      { at: 0, kind: 'start' },
      { at: 5, kind: 'start' },
      { at: 10, kind: 'end' },
      { at: 30, kind: 'end' },
    ]);
  });

  it('keeps empty tracks as rows', () => {
    expect(composeTimeline([{ nodes: [] }, { nodes: [] }]).tracks).toHaveLength(2);
  });

  it('names the track in validation errors', () => {
    expect(() => composeTimeline([{ nodes: [] }, { nodes: [{ name: 'x', start: 5, end: 1 }] }])).toThrow(
      'Track #1, node #0'
    );
  });

  it('renders one labelled bar per track', () => {
    const { bars } = renderTimelineHtml(composeTimeline(tracks));
    expect(bars.match(/data-bar-frame/g)).toHaveLength(3);
    expect(bars).toContain('aria-label="test"');
  });
});

describe('renderTimelineHtml', () => {
  it('renders one positioned node per item', () => {
    const { bars: html } = renderTimelineHtml(single(example));
    expect(html).toContain('style="--span:20"');
    expect(html).toContain('style="--start:12;--end:14"');
    expect(html.match(/data-timeline-node/g)).toHaveLength(4);
  });

  it('renders formatted ticks with offset and absolute value', () => {
    const layout = single([{ name: 'a', start: 100, end: 160 }]);
    const { ruler: html } = renderTimelineHtml(layout, (offset, value) => `${offset}@${value}`);
    expect(html).toContain('<span data-tick="start" style="--at:0">0@100</span>');
    expect(html).toContain('<span data-tick="end" style="--at:60">60@160</span>');
  });

  it('escapes names', () => {
    const { bars: html } = renderTimelineHtml(single([{ name: '<img onerror="x">', start: 0, end: 1 }]));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img onerror=&quot;x&quot;&gt;');
  });
});
