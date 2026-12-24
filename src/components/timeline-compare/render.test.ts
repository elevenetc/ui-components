import { describe, expect, it } from 'vitest';
import { composeCompare, type CompareOptions } from './compare.ts';
import { matchRuns } from './matching.ts';
import type { CompareRun } from './model.ts';
import { renderPickerListHtml, renderRowsHtml, renderTableHtml, renderTicksHtml } from './render.ts';
import { DEFAULT_SELECTION } from './selection.ts';

const options: CompareOptions = { order: 'start', unitSeconds: 1, noun: 'order', groups: [], sources: [] };
const render = { unitSeconds: 1, noun: 'order' };

const run = (runId: string, label: string, start: number, end: number | null): CompareRun => ({
  runId,
  anchor: 0,
  events: [{ spanId: 's', sourceId: 'k', eventKey: 'e', label, start, end }],
});

describe('renderRowsHtml', () => {
  it('escapes labels', () => {
    const layout = composeCompare(matchRuns([run('a', '<b>', 0, 10), run('b', '<b>', 0, 10)]), { ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, options);
    const html = renderRowsHtml(layout, { ...render, openLanes: new Set<string>() });
    expect(html).toContain('&lt;b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('draws one spread line per aggregate row, a collapsed one as a single tick', () => {
    const layout = composeCompare(matchRuns([run('a', 'E', 5, 5), run('b', 'E', 5, 5)]), { ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, options);
    expect(renderRowsHtml(layout, { ...render, openLanes: new Set<string>() })).toContain('data-whisker data-collapsed');
  });

  it('draws a span without an end as a fading bar, without a label', () => {
    const layout = composeCompare(
      matchRuns([run('a', 'E', 0, 10), run('x', 'E', 3, null)]),
      { ...DEFAULT_SELECTION, mode: 'individual', groupA: ['a'], run: 'x' },
      options,
    );
    expect(renderRowsHtml(layout, { ...render, openLanes: new Set<string>() })).toContain('<span data-bar="b" data-open style="--x0:3;');
  });

  it('draws no A bar for an extra step', () => {
    const empty = (runId: string): CompareRun => ({ runId, anchor: 0, events: [] });
    const layout = composeCompare(
      matchRuns([run('a', 'E', 0, 10), empty('b'), empty('c'), run('x', 'E', 0, 12)]),
      { ...DEFAULT_SELECTION, mode: 'individual', groupA: ['a', 'b', 'c'], run: 'x' },
      options,
    );
    const html = renderRowsHtml(layout, { ...render, openLanes: new Set<string>() });
    expect(html).toContain('data-bar="b"');
    expect(html).not.toContain('data-bar="a"');
    expect(html).not.toContain('data-whisker');
  });

  it('makes only lanes clickable: an event row is not a button', () => {
    const layout = composeCompare(matchRuns([run('a', 'E', 0, 10), run('b', 'E', 0, 20)]), { ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, options);
    const html = renderRowsHtml(layout, { ...render, openLanes: new Set<string>() });
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain('aria-expanded');
  });
});

describe('lanes', () => {
  const twoEvents = (runId: string, cook: number): CompareRun => ({
    runId,
    anchor: 0,
    events: [
      { spanId: 'c', sourceId: 'k', eventKey: 'cook', label: 'Cook', start: 0, end: cook },
      { spanId: 'p', sourceId: 'k', eventKey: 'pack', label: 'Pack', start: cook, end: cook + 5 },
    ],
  });
  const layout = composeCompare(matchRuns([twoEvents('a', 10), twoEvents('b', 20)]), { ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, options);

  it('shows a collapsed source as one line of unlabelled bars', () => {
    const html = renderRowsHtml(layout, { ...render, openLanes: new Set<string>() });
    expect(html.match(/data-row /g)).toHaveLength(1);
    expect(html).toContain('data-lane="k"');
    expect(html.match(/data-bar=/g)).toHaveLength(2);
    expect(html).not.toContain('data-bar-label');
    expect(html).not.toContain('data-whisker');
  });

  it('shows an open source as a header and one row per event', () => {
    const html = renderRowsHtml(layout, { ...render, openLanes: new Set(['k']) });
    expect(html.match(/data-row /g)).toHaveLength(3);
    expect(html.match(/data-child/g)).toHaveLength(2);
    expect(html).toContain('<span data-bar-label>0:15</span>');
  });

  it('totals the source: median of summed durations', () => {
    expect(layout.lanes[0]!.total.cells[2]!.text).toBe('0:20');
  });
});

describe('Individual cells', () => {
  it('calls a duration within 5% of P50 the same', () => {
    const runs = [...Array.from({ length: 20 }, (_, index) => run(`a${index}`, 'E', 0, 100)), run('x', 'E', 0, 104)];
    const individual = composeCompare(matchRuns(runs), { ...DEFAULT_SELECTION, mode: 'individual', groupA: runs.slice(0, 20).map((r) => r.runId), run: 'x' }, options);
    expect(individual.rows[0]!.cells[2]!.text).toBe('same');
  });
});

describe('other fragments', () => {
  it('formats ruler ticks as clock time', () => {
    expect(renderTicksHtml([0, 300], { min: 0, max: 600 }, 1)).toContain('>5:00</span>');
    expect(renderTicksHtml([0, 580], { min: 0, max: 600 }, 1, 30)).toContain('data-tick data-end style="--x0:580"');
  });

  it('renders a screen-reader table', () => {
    const layout = composeCompare(matchRuns([run('a', 'E', 0, 10), run('b', 'E', 0, 20)]), { ...DEFAULT_SELECTION, groupA: ['a', 'b'] }, options);
    expect(renderTableHtml(layout, 'Caption')).toContain('<th scope="row">E</th>');
  });

  it('marks runs that are in the other group', () => {
    const html = renderPickerListHtml([run('a', 'E', 0, 1)], new Set(['a']), { name: 'B', ids: new Set(['a']) });
    expect(html).toContain('checked');
    expect(html).toContain('Also in group B');
  });
});
