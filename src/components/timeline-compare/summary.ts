import type { MatchedRuns, Observation } from './matching.ts';
import { computeStats, type Stats } from './stats.ts';

/** Statistics of one row over one group of runs. Missing, open and invalid spans never add a sample. */
export interface RowSummary {
  /** Runs in the group that can be placed (they have an anchor). */
  eligible: number;
  /** Eligible runs that have the event at all. */
  present: number;
  valid: number;
  open: number;
  invalid: number;
  missing: number;
  start: Stats | null;
  end: Stats | null;
  duration: Stats | null;
}

/** `runIds` must already be eligible (anchored, deduplicated). */
export function summarizeRow(matched: MatchedRuns, rowKey: string, runIds: readonly string[]): RowSummary {
  const found = runIds.map((runId) => matched.observations.get(runId)?.get(rowKey));
  const valid = found.filter((observation): observation is Extract<Observation, { kind: 'valid' }> => observation?.kind === 'valid');
  const count = (kind: Observation['kind']): number => found.filter((observation) => observation?.kind === kind).length;
  const missing = found.filter((observation) => observation === undefined).length;
  return {
    eligible: runIds.length,
    present: runIds.length - missing,
    valid: valid.length,
    open: count('open'),
    invalid: count('invalid'),
    missing,
    // The same complete observations feed all three series
    start: computeStats(valid.map((observation) => observation.start)),
    end: computeStats(valid.map((observation) => observation.end)),
    duration: computeStats(valid.map((observation) => observation.duration)),
  };
}
