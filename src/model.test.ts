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
    const layout = layoutTimeline(example);
    expect(layout.origin).toBe(0);
    expect(layout.span).toBe(20);
    expect(layout.items).toEqual(example);
  });

  it('sorts by start and normalizes large absolute values', () => {
    const base = 1_700_000_000_000;
    const layout = layoutTimeline([
      { name: 'b', start: base + 500, end: base + 1000 },
      { name: 'a', start: base, end: base + 100 },
    ]);
    expect(layout.origin).toBe(base);
    expect(layout.span).toBe(1000);
    expect(layout.items).toEqual([
      { name: 'a', start: 0, end: 100 },
      { name: 'b', start: 500, end: 1000 },
    ]);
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

  it('builds one tick per unique boundary, labels pointing into their node', () => {
    expect(layoutTimeline(example).ticks).toEqual([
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
    const { ticks } = layoutTimeline([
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
    expect(layoutTimeline([{ name: 'point', start: 3, end: 3 }]).ticks).toEqual([{ at: 0, kind: 'start' }]);
    const { ticks } = layoutTimeline([
      { name: 'range', start: 0, end: 10 },
      { name: 'end-point', start: 10, end: 10 },
    ]);
    expect(ticks.at(-1)).toEqual({ at: 10, kind: 'end' });
  });

  it('rejects invalid nodes', () => {
    expect(() => layoutTimeline([{ name: 'x', start: 5, end: 1 }])).toThrow(RangeError);
    expect(() => layoutTimeline([{ name: 'x', start: Number.NaN, end: 1 }])).toThrow(RangeError);
  });
});

describe('renderTimelineHtml', () => {
  it('renders one positioned node per item', () => {
    const { bar: html } = renderTimelineHtml(layoutTimeline(example));
    expect(html).toContain('style="--span:20"');
    expect(html).toContain('style="--start:12;--end:14"');
    expect(html.match(/data-timeline-node/g)).toHaveLength(4);
  });

  it('renders formatted ticks with offset and absolute value', () => {
    const layout = layoutTimeline([{ name: 'a', start: 100, end: 160 }]);
    const { ruler: html } = renderTimelineHtml(layout, (offset, value) => `${offset}@${value}`);
    expect(html).toContain('<span data-tick="start" style="--at:0">0@100</span>');
    expect(html).toContain('<span data-tick="end" style="--at:60">60@160</span>');
  });

  it('escapes names', () => {
    const { bar: html } = renderTimelineHtml(layoutTimeline([{ name: '<img onerror="x">', start: 0, end: 1 }]));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img onerror=&quot;x&quot;&gt;');
  });
});
