import { describe, expect, it } from 'vitest';
import { renderSummaryHtml } from './render.ts';
import { revealScroll, summarizeTimeline } from './summary.ts';

describe('summarizeTimeline', () => {
  it('combines all tracks: total span, count, longest and shortest node', () => {
    const summary = summarizeTimeline([
      { nodes: [{ name: 'a', start: 10, end: 20 }, { name: 'b', start: 20, end: 60 }] },
      { nodes: [{ name: 'c', start: 5, end: 7 }, { name: 'd', start: 30, end: 70 }] },
    ]);
    expect(summary).toEqual({
      total: 65,
      count: 4,
      longest: { track: 0, index: 1 },
      shortest: { track: 1, index: 0 },
    });
  });

  it('picks the first node on ties and accepts zero-length nodes', () => {
    const summary = summarizeTimeline([
      { nodes: [{ name: 'a', start: 0, end: 5 }, { name: 'b', start: 5, end: 5 }] },
      { nodes: [{ name: 'c', start: 6, end: 11 }, { name: 'd', start: 11, end: 11 }] },
    ]);
    expect(summary.longest).toEqual({ track: 0, index: 0 });
    expect(summary.shortest).toEqual({ track: 0, index: 1 });
  });

  it('counts open nodes up to the latest time', () => {
    const summary = summarizeTimeline([
      { nodes: [{ name: 'a', start: 10, end: 20 }] },
      { nodes: [{ name: 'open', start: 0 }, { name: 'b', start: 30, end: 31 }] },
    ]);
    expect(summary).toEqual({ total: 31, count: 3, longest: { track: 1, index: 0 }, shortest: { track: 1, index: 1 } });
  });

  it('counts a followed open node up to the next node of its track', () => {
    const summary = summarizeTimeline([{ nodes: [{ name: 'open', start: 0 }, { name: 'next', start: 2, end: 30 }] }]);
    expect(summary).toMatchObject({ total: 30, longest: { track: 0, index: 1 }, shortest: { track: 0, index: 0 } });
  });

  it('is empty without nodes', () => {
    expect(summarizeTimeline([{ nodes: [] }, { nodes: [] }])).toEqual({
      total: 0,
      count: 0,
      longest: null,
      shortest: null,
    });
  });
});

describe('revealScroll', () => {
  const viewport = { scrollLeft: 100, width: 200 };

  it('keeps the scroll when the range is fully visible', () => {
    expect(revealScroll(100, 300, viewport)).toBe(100);
    expect(revealScroll(150, 160, viewport)).toBe(100);
  });

  it('centres a range that is partly or fully outside', () => {
    expect(revealScroll(500, 520, viewport)).toBe(410);
    expect(revealScroll(90, 110, viewport)).toBe(0);
    expect(revealScroll(290, 310, viewport)).toBe(200);
  });

  it('aligns a range wider than the viewport to its start', () => {
    expect(revealScroll(400, 900, viewport)).toBe(400);
  });

  it('never scrolls before the start', () => {
    expect(revealScroll(10, 20, viewport)).toBe(0);
  });
});

describe('renderSummaryHtml', () => {
  it('renders totals and the longest/shortest name as a button', () => {
    const html = renderSummaryHtml({
      total: '1:10',
      count: 4,
      longest: { name: 'Downloading', duration: '0:40' },
      shortest: { name: 'Init', duration: '0:22' },
    });
    expect(html).toContain('<dt>Total time</dt><dd>1:10</dd>');
    expect(html).toContain('<dt>Items</dt><dd>4</dd>');
    expect(html).toContain('<dt>Longest</dt><dd>0:40</dd>');
    expect(html).toContain('<button type="button" data-show="longest" title="Show Downloading">Downloading</button>');
    expect(html).toContain('data-show="longest"');
    expect(html).toContain('data-show="shortest"');
  });

  it('omits longest and shortest without nodes', () => {
    const html = renderSummaryHtml({ total: '0:00', count: 0, longest: null, shortest: null });
    expect(html).toContain('<dt>Items</dt><dd>0</dd>');
    expect(html).not.toContain('data-show');
  });

  it('escapes node names', () => {
    const html = renderSummaryHtml({ total: '0', count: 1, longest: { name: '<x>', duration: '1' }, shortest: null });
    expect(html).not.toContain('<x>');
    expect(html).toContain('&lt;x&gt;');
  });
});
