import { describe, expect, it } from 'vitest';
import { matchRuns } from './matching.ts';
import type { CompareRun } from './model.ts';
import { summarizeRow } from './summary.ts';

const run = (runId: string, start: number, end: number | null): CompareRun => ({
  runId,
  anchor: 0,
  events: [{ spanId: 's', sourceId: 'k', eventKey: 'cooking', label: 'Cooking', start, end }],
});

const matched = matchRuns([
  run('valid1', 0, 10),
  run('valid2', 5, 25),
  run('open', 0, null),
  run('invalid', 10, 5),
  { runId: 'missing', anchor: 0, events: [] },
]);
const key = matched.rows[0]!.key;

describe('summarizeRow', () => {
  it('counts every state and samples only complete spans', () => {
    const summary = summarizeRow(matched, key, ['valid1', 'valid2', 'open', 'invalid', 'missing']);
    expect(summary).toMatchObject({ eligible: 5, present: 4, valid: 2, open: 1, invalid: 1, missing: 1 });
    expect(summary.duration).toMatchObject({ n: 2, p50: 15 });
    expect(summary.start).toMatchObject({ n: 2, p50: 2.5 });
    expect(summary.end).toMatchObject({ n: 2, p50: 17.5 });
  });

  it('returns null statistics without samples (never zero)', () => {
    const summary = summarizeRow(matched, key, ['open', 'missing']);
    expect(summary.duration).toBeNull();
    expect(summary.start).toBeNull();
  });
});

