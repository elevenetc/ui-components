import { describe, expect, it } from 'vitest';
import { composeCompare, type CompareOptions } from './compare.ts';
import { matchRuns } from './matching.ts';
import type { CompareRun } from './model.ts';
import { DEFAULT_SELECTION, type CompareSelection } from './selection.ts';

const options: CompareOptions = { order: 'start', unitSeconds: 1, noun: 'order', groups: [], sources: [] };

const run = (runId: string, events: [string, number, number | null][], anchor: number | null = 0): CompareRun => ({
  runId,
  anchor,
  events: events.map(([key, start, end]) => ({ spanId: key, sourceId: 's', eventKey: key, label: key, start, end })),
});

/** `count` runs with a `cook` span of the given durations, cycling. */
const cohort = (prefix: string, count: number, durations: number[]): CompareRun[] =>
  Array.from({ length: count }, (_, index) => run(`${prefix}${index}`, [['cook', 0, durations[index % durations.length]!]]));

const compose = (runs: CompareRun[], selection: Partial<CompareSelection>) =>
  composeCompare(matchRuns(runs), { ...DEFAULT_SELECTION, ...selection }, options);

describe('composeCompare prompts', () => {
  const runs = cohort('a', 3, [10]);

  it('needs at least 2 runs in Aggregate', () => {
    expect(compose(runs, { groupA: ['a0'] }).prompt).toBe('Select at least 2 orders');
    expect(compose(runs, { groupA: ['a0', 'a1'] }).prompt).toBeNull();
  });

  it('needs a run in Individual', () => {
    expect(compose(runs, { mode: 'individual', groupA: ['a0'] }).prompt).toContain('Pick an order');
  });

  it('cannot plot a run without an anchor', () => {
    const layout = compose([...runs, run('x', [['cook', 0, 5]], null)], { mode: 'individual', groupA: ['a0'], run: 'x' });
    expect(layout.prompt).toContain('no anchor');
  });

  it('needs both groups in Group vs group', () => {
    expect(compose(runs, { mode: 'groups', groupA: ['a0'] }).prompt).toContain('each group');
  });
});

describe('Individual alerts', () => {
  // P95 of 20 samples 1..20 = 19.05
  const baseline = Array.from({ length: 20 }, (_, index) => run(`b${index}`, [['cook', 0, index + 1]]));
  const ids = baseline.map((r) => r.runId);

  it('colours a run longer than P50 red', () => {
    const layout = compose([...baseline, run('x', [['cook', 0, 20]])], { mode: 'individual', groupA: ids, run: 'x' });
    expect(layout.rows[0]!.alert).toBe(true);
  });

  it('colours a run shorter than P50 green', () => {
    const layout = compose([...baseline, run('x', [['cook', 0, 1]])], { mode: 'individual', groupA: ids, run: 'x' });
    expect(layout.rows[0]).toMatchObject({ alert: false, fast: true });
    expect(layout.rows[0]!.cells.map((cell) => cell.tone)).toEqual(['fast', undefined, 'fast']);
  });

  it('leaves a run within 5% of P50 uncoloured', () => {
    const runs = [...cohort('c', 20, [10]), run('x', [['cook', 0, 10]])];
    const layout = compose(runs, { mode: 'individual', groupA: runs.slice(0, 20).map((r) => r.runId), run: 'x' });
    expect(layout.rows[0]).toMatchObject({ alert: false, fast: false });
  });

  it('colours small samples too', () => {
    const layout = compose([...baseline, run('x', [['cook', 0, 100]])], { mode: 'individual', groupA: ids.slice(0, 3), run: 'x' });
    expect(layout.rows[0]!.alert).toBe(true);
  });

  it('labels absent events and missing baselines', () => {
    const layout = compose([...cohort('a', 2, [10]), run('x', [['other', 0, 3]])], { mode: 'individual', groupA: ['a0', 'a1'], run: 'x' });
    const byLabel = new Map(layout.rows.map((row) => [row.label, row]));
    expect(byLabel.get('cook')).toMatchObject({ status: 'Absent in run' });
    expect(byLabel.get('cook')!.cells[0]!.text).toBe('Absent');
    expect(byLabel.get('other')).toMatchObject({ status: 'No baseline' });
  });

  it('keeps the actual bars when excluding the run empties A', () => {
    const layout = compose([run('x', [['cook', 0, 3]])], { mode: 'individual', groupA: ['x'], run: 'x' });
    expect(layout.prompt).toBeNull();
    expect(layout.rows[0]!.actual?.kind).toBe('valid');
    expect(layout.warnings.some((w) => w.includes('no baseline'))).toBe(true);
  });

  it('shows a span without an end as such, without a percentage, drawn to the next event or the plot end', () => {
    const layout = compose([...cohort('a', 2, [10]), run('x', [['cook', 4, null]])], { mode: 'individual', groupA: ['a0', 'a1'], run: 'x' });
    expect(layout.rows[0]!.cells.map((cell) => cell.text)).toEqual(['No end', '0:10', '\u2014']);
    expect(layout.rows[0]!.openEnd).toBeNull();
    const next = compose([...cohort('a', 2, [10]), run('x', [['cook', 4, null], ['pack', 9, 12]])], { mode: 'individual', groupA: ['a0', 'a1'], run: 'x' });
    expect(next.rows.find((row) => row.label === 'cook')!.openEnd).toBe(9);
  });
});

describe('Group vs group', () => {
  it('keeps the slot of a one-sided row and shows no delta', () => {
    const runs = [run('a', [['cook', 0, 10]]), run('b', [['cook', 0, 12], ['pack', 12, 15]])];
    const layout = compose(runs, { mode: 'groups', groupA: ['a'], groupB: ['b'] });
    const pack = layout.rows.find((row) => row.label === 'pack')!;
    expect(pack.cells.map((cell) => cell.text)).toEqual(['Absent', '0:03', '\u2014']);
    expect(pack.status).toBe('Absent in A');
  });

  it('compares group medians', () => {
    const runs = [...cohort('a', 3, [10, 20, 60]), ...cohort('b', 3, [10])];
    const layout = composeCompare(
      matchRuns(runs),
      { ...DEFAULT_SELECTION, mode: 'groups', groupA: ['a0', 'a1', 'a2'], groupB: ['b0', 'b1', 'b2'] },
      options,
    );
    expect(layout.columns).toEqual(['A P50', 'B P50', 'Change']);
    expect(layout.rows[0]!.cells.map((cell) => cell.text)).toEqual(['0:20', '0:10', '\u22120:10']);
  });
});
