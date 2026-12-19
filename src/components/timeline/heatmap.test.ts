import { describe, expect, it } from 'vitest';
import { durationHeat, durationRange, isHighlight } from './heatmap.ts';
import { composeTimeline } from './model.ts';
import { renderTimelineHtml } from './render.ts';

const tracks = [
  { nodes: [{ name: 'short', start: 0, end: 2 }, { name: 'mid', start: 2, end: 8 }] },
  { nodes: [{ name: 'long', start: 0, end: 12 }] },
];

describe('durationRange', () => {
  it('spans the shortest and longest node across all tracks', () => {
    expect(durationRange(composeTimeline(tracks))).toEqual({ min: 2, max: 12 });
  });

  it('is null without nodes', () => {
    expect(durationRange(composeTimeline([{ nodes: [] }, { nodes: [] }]))).toBeNull();
  });
});

describe('durationHeat', () => {
  const range = { min: 2, max: 12 };

  it('maps shortest to 0, longest to 1, linear in between', () => {
    expect(durationHeat(2, range)).toBe(0);
    expect(durationHeat(12, range)).toBe(1);
    expect(durationHeat(7, range)).toBe(0.5);
  });

  it('treats equal durations as shortest', () => {
    expect(durationHeat(5, { min: 5, max: 5 })).toBe(0);
  });

  it('clamps out-of-range durations', () => {
    expect(durationHeat(0, range)).toBe(0);
    expect(durationHeat(20, range)).toBe(1);
  });
});

describe('isHighlight', () => {
  it('accepts known modes only', () => {
    expect(isHighlight('default')).toBe(true);
    expect(isHighlight('heatmap')).toBe(true);
    expect(isHighlight('rainbow')).toBe(false);
    expect(isHighlight(undefined)).toBe(false);
  });
});

describe('renderTimelineHtml: heat and track colour', () => {
  it('renders the heat of every node, rounded', () => {
    const { bars } = renderTimelineHtml(
      composeTimeline([{ nodes: [...tracks[0]!.nodes, { name: 'third', start: 0, end: 5 }] }, tracks[1]!]),
    );
    expect(bars).toContain('--start:0;--end:2;--heat:0"');
    expect(bars).toContain('--start:2;--end:8;--heat:0.4"');
    expect(bars).toContain('--start:0;--end:5;--heat:0.3"');
    expect(bars).toContain('--start:0;--end:12;--heat:1"');
  });

  it('marks coloured tracks and escapes the colour', () => {
    const { bars } = renderTimelineHtml(
      composeTimeline([{ color: 'rgb(1 2 3)', nodes: [] }, { color: '"red"', nodes: [] }, { nodes: [] }]),
    );
    expect(bars).toContain('data-track="0" data-colored style="--span:1;--track-color:rgb(1 2 3)"');
    expect(bars).toContain('--track-color:&quot;red&quot;');
    expect(bars).toContain('data-track="2" style="--span:1"');
  });
});

describe('composeTimeline: track colour', () => {
  it('passes the colour through', () => {
    expect(composeTimeline([{ color: '#f00', nodes: [] }]).tracks[0]!.color).toBe('#f00');
  });

  it('rejects colours that are not strings or could break out of the style', () => {
    expect(() => composeTimeline([{ color: 42 as unknown as string, nodes: [] }])).toThrow(TypeError);
    expect(() => composeTimeline([{ color: '', nodes: [] }])).toThrow(TypeError);
    expect(() => composeTimeline([{ color: 'red; display: none', nodes: [] }])).toThrow(/Track #0/);
  });
});
