import { describe, expect, it } from 'vitest';
import { composeTimeline, type TimelineNode } from './model.ts';
import { renderTicksHtml, renderTimelineHtml } from './render.ts';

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
    expect(layout.tracks[0]!.items).toEqual(example.map((node, index) => ({ ...node, index })));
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
      { name: 'a', index: 1, start: 0, end: 100 },
      { name: 'b', index: 0, start: 500, end: 1000 },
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
      { label: 'build', items: [{ name: 'compile', index: 0, start: 0, end: 10 }] },
      { label: 'test', items: [{ name: 'unit', index: 0, start: 5, end: 30 }] },
      { label: 'empty', items: [] },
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

  it('renders a subtitle above the bar only when set, named after it by default', () => {
    const { bars } = renderTimelineHtml(
      composeTimeline([
        { subtitle: 'VMs <1>', nodes: [] },
        { label: 'mem', subtitle: 'Memory', nodes: [] },
        { nodes: [] },
      ]),
    );
    expect(bars.match(/data-subtitle /g)).toHaveLength(2);
    expect(bars).toContain('<span data-subtitle-text>VMs &lt;1&gt;</span>');
    expect(bars).toContain('aria-label="VMs &lt;1&gt;"');
    expect(bars).toContain('aria-label="mem"');
  });

  it('shows the total node duration on the right of the subtitle only', () => {
    const { bars } = renderTimelineHtml(
      composeTimeline([
        { subtitle: 'VMs', nodes: [{ name: 'a', start: 0, end: 10 }, { name: 'b', start: 20, end: 25 }] },
        { subtitle: 'idle', nodes: [] },
        { label: 'no subtitle', nodes: [{ name: 'c', start: 0, end: 30 }] },
      ]),
      undefined,
      { formatTotal: (duration) => `<${duration}>` },
    );
    expect(bars).toContain('<span data-subtitle-text>VMs</span><span data-track-total title="Total duration">&lt;15&gt;</span></div>');
    expect(bars).toContain('<span data-subtitle-text>idle</span><span data-track-total title="Total duration">&lt;0&gt;</span></div>');
    expect(bars.match(/data-track-total/g)).toHaveLength(2);
  });

  it('carries subtitles into the layout', () => {
    expect(composeTimeline([{ subtitle: 'VMs', nodes: [{ name: 'a', start: 0, end: 1 }] }]).tracks[0]?.subtitle).toBe('VMs');
    expect(composeTimeline([{ subtitle: 'VMs', nodes: [] }]).tracks[0]?.subtitle).toBe('VMs');
  });

  it('tags each lane with its track index', () => {
    const { bars } = renderTimelineHtml(composeTimeline(tracks));
    expect(bars.match(/data-track="\d"/g)).toEqual(['data-track="0"', 'data-track="1"', 'data-track="2"']);
  });

  it('renders tracks in the given order, keeping their input index', () => {
    const { bars } = renderTimelineHtml(composeTimeline(tracks), undefined, { order: [2, 0, 1] });
    expect(bars.match(/data-track="\d"/g)).toEqual(['data-track="2"', 'data-track="0"', 'data-track="1"']);
  });
});

describe('renderTimelineHtml', () => {
  it('renders one positioned node per item', () => {
    const { bars: html } = renderTimelineHtml(single(example));
    expect(html).toContain('style="--span:20"');
    expect(html).toContain('style="--start:12;--end:14;--heat:0.111"');
    expect(html.match(/data-timeline-node/g)).toHaveLength(4);
  });

  it('tags nodes with their input index, not their sorted position', () => {
    const { bars: html } = renderTimelineHtml(
      single([
        { name: 'late', start: 5, end: 6 },
        { name: 'early', start: 0, end: 1 },
      ]),
    );
    expect(html.match(/data-index="\d"/g)).toEqual(['data-index="1"', 'data-index="0"']);
  });

  it('renders formatted node times with offset and absolute value', () => {
    const layout = single([{ name: 'a', start: 100, end: 160 }]);
    const { bars: html } = renderTimelineHtml(layout, (offset, value) => `${offset}@${value}`);
    expect(html).toContain('<span data-times><span data-time="start">0@100</span><span data-time="end">60@160</span></span>');
    expect(html).toContain('title="a (0@100 \u2013 60@160)"');
  });

  it('renders an empty ruler with the shared span', () => {
    expect(renderTimelineHtml(single(example)).ruler).toBe('<div data-ruler style="--span:20" aria-hidden="true"></div>');
  });

  it('escapes names', () => {
    const { bars: html } = renderTimelineHtml(single([{ name: '<img onerror="x">', start: 0, end: 1 }]));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img onerror=&quot;x&quot;&gt;');
  });
});

describe('renderTicksHtml', () => {
  it('renders formatted ticks with offset and absolute value', () => {
    expect(renderTicksHtml([0, 30], 100, (offset, value) => `${offset}@${value}`)).toBe(
      '<span data-tick style="--at:0">0@100</span><span data-tick style="--at:30">30@130</span>'
    );
  });
});
