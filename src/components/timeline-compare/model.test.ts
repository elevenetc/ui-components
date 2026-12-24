import { describe, expect, it } from 'vitest';
import { assertValidGroups, assertValidSources, normalizeRuns, type CompareRun } from './model.ts';

const span = { spanId: 's1', sourceId: 'k', eventKey: 'cooking', label: 'Cooking', start: 10, end: 20 };
const run = (overrides: Partial<CompareRun> = {}): CompareRun => ({ runId: 'r1', anchor: 0, events: [span], ...overrides });

describe('normalizeRuns', () => {
  it('drops identical duplicate runs silently', () => {
    const { runs, conflicts } = normalizeRuns([run(), run()]);
    expect(runs).toHaveLength(1);
    expect(conflicts).toEqual([]);
  });

  it('keeps the first of conflicting runs and reports it', () => {
    const { runs, conflicts } = normalizeRuns([run(), run({ anchor: 5 })]);
    expect(runs[0]!.anchor).toBe(0);
    expect(conflicts[0]).toContain('"r1"');
  });

  it('dedupes identical spans and omits conflicting ones', () => {
    expect(normalizeRuns([run({ events: [span, span] })]).runs[0]!.events).toHaveLength(1);
    const { runs, conflicts } = normalizeRuns([run({ events: [span, { ...span, end: 30 }] })]);
    expect(runs[0]!.events).toHaveLength(0);
    expect(conflicts[0]).toContain('"s1"');
  });

  it('keeps bad values for matching to count', () => {
    expect(normalizeRuns([run({ events: [{ ...span, end: 5 }] })]).runs[0]!.events).toHaveLength(1);
  });

  it('throws on structural errors, naming the item', () => {
    expect(() => normalizeRuns([run({ runId: '' })])).toThrow('Run #0: runId');
    expect(() => normalizeRuns([run({ events: [{ ...span, label: 1 as unknown as string }] })])).toThrow('Run "r1", span #0 "s1": label');
    expect(() => normalizeRuns([run({ anchor: Number.NaN })])).toThrow('anchor');
    expect(() => normalizeRuns([run({ workflowId: 'a' }), run({ runId: 'r2', workflowId: 'b' })])).toThrow('one workflow');
  });
});

describe('assertValidSources', () => {
  it('rejects unsafe colours', () => {
    expect(() => assertValidSources([{ id: 'k', color: 'red;x' }])).toThrow('color');
    expect(() => assertValidSources([{ id: 'k', color: '#fff' }])).not.toThrow();
  });
});

describe('assertValidGroups', () => {
  it('requires string run IDs', () => {
    expect(() => assertValidGroups([{ id: 'g', label: 'G', runIds: [1 as unknown as string] }])).toThrow('runIds');
  });
});
