import type { CompareRun, CompareSpan } from './model.ts';

/** One event of one run, as offsets from the run's anchor. */
export type Observation =
  | { kind: 'valid'; start: number; end: number; duration: number }
  /** Started, no end: drawn fading out as in the timeline, never a statistics sample. */
  | { kind: 'open'; start: number }
  | { kind: 'invalid'; reason: string };

/** One comparable event across runs: same source, event key and occurrence. */
export interface CompareRow {
  key: string;
  sourceId: string;
  eventKey: string;
  /** Span label, with `#n` or the occurrence key appended when the event repeats. */
  label: string;
  /** Position in the first-appearance order across all runs. */
  index: number;
}

/** All events of one source, like a timeline track. Its observations hold the whole source per run. */
export interface CompareLane {
  key: string;
  sourceId: string;
  /** Position of the source's first row. */
  index: number;
  rowKeys: readonly string[];
}

export interface MatchedRuns {
  runs: ReadonlyMap<string, CompareRun>;
  rows: readonly CompareRow[];
  lanes: readonly CompareLane[];
  /** `runId → row or lane key → observation`. A missing entry means the run has no such event. */
  observations: ReadonlyMap<string, ReadonlyMap<string, Observation>>;
  /** Runs without an anchor: they are excluded from every group and counted separately. */
  noAnchor: ReadonlySet<string>;
  /** Some event repeats without an occurrence key, so attempts are matched by their order. */
  ordinalMatching: boolean;
}

/**
 * Matches the events of all runs into rows. Repeats of an event (retries) stay separate rows: by `occurrenceKey` when
 * given, otherwise numbered `#1`, `#2`… by start then span ID, before incomplete spans are excluded, so a retry is never
 * merged into one long span.
 */
export function matchRuns(runs: readonly CompareRun[]): MatchedRuns {
  const rows = new Map<string, CompareRow & { occurrence: string; label: string }>();
  // Occurrences seen per source/event pair, to decide whether labels need a suffix
  const occurrences = new Map<string, Set<string>>();
  const observations = new Map<string, Map<string, Observation>>();
  const noAnchor = new Set<string>();
  let ordinalMatching = false;

  for (const run of runs) {
    const byPair = new Map<string, CompareSpan[]>();
    run.events.forEach((span) => {
      const pair = pairKey(span);
      byPair.set(pair, [...(byPair.get(pair) ?? []), span]);
    });
    const observed = new Map<string, Observation>();
    for (const [pair, spans] of byPair) {
      const keyless = spans.filter((span) => span.occurrenceKey === undefined).sort(byStartThenId);
      if (keyless.length > 1) ordinalMatching = true;
      const occurrenceOf = (span: CompareSpan): string =>
        span.occurrenceKey === undefined ? `#${keyless.indexOf(span) + 1}` : `·${span.occurrenceKey}`;
      // Attempts in their numbered order, so rows appear as #1, #2…
      for (const span of [...keyless, ...spans.filter((s) => s.occurrenceKey !== undefined)]) {
        const occurrence = occurrenceOf(span);
        const key = rowKey(span.sourceId, span.eventKey, occurrence);
        occurrences.set(pair, (occurrences.get(pair) ?? new Set()).add(occurrence));
        if (!rows.has(key)) {
          rows.set(key, { key, sourceId: span.sourceId, eventKey: span.eventKey, label: span.label, index: rows.size, occurrence });
        }
        if (run.anchor === null) continue;
        // Two spans sharing an occurrence key can't both be the same step
        observed.set(key, observed.has(key) ? { kind: 'invalid', reason: 'duplicate occurrence' } : observe(span, run.anchor));
      }
    }
    if (run.anchor === null) noAnchor.add(run.runId);
    observations.set(run.runId, observed);
  }

  const labelled = [...rows.values()].map(({ occurrence, ...row }): CompareRow => {
    const repeats = (occurrences.get(pairKey(row))?.size ?? 0) > 1;
    return { ...row, label: repeats ? `${row.label} ${occurrence.replace(/^·/, '· ')}` : row.label };
  });
  const lanes = lanesOf(labelled);
  for (const observed of observations.values()) {
    for (const lane of lanes) {
      const total = laneObservation(lane.rowKeys.flatMap((key) => observed.get(key) ?? []));
      if (total !== undefined) observed.set(lane.key, total);
    }
  }
  return {
    runs: new Map(runs.map((run) => [run.runId, run])),
    rows: labelled,
    lanes,
    observations,
    noAnchor,
    ordinalMatching,
  };
}

/**
 * Stable row key. Repeats without an occurrence key are `#1`, `#2`…; with one, `·<key>`. JSON, because the key goes
 * through HTML attributes, which can't hold every separator (NUL becomes U+FFFD).
 */
export function rowKey(sourceId: string, eventKey: string, occurrence = '#1'): string {
  return JSON.stringify([sourceId, eventKey, occurrence]);
}

export function laneKey(sourceId: string): string {
  return JSON.stringify([sourceId]);
}

function lanesOf(rows: readonly CompareRow[]): CompareLane[] {
  const lanes = new Map<string, CompareLane & { rowKeys: string[] }>();
  for (const row of rows) {
    const lane = lanes.get(row.sourceId) ?? { key: laneKey(row.sourceId), sourceId: row.sourceId, index: row.index, rowKeys: [] };
    lane.rowKeys.push(row.key);
    lanes.set(row.sourceId, lane);
  }
  return [...lanes.values()];
}

/**
 * A whole source in one run: first start to last end of its complete events, and their summed duration, like the
 * timeline's track total. With an event without an end the total has no end either, so it is left out of the
 * comparison: summing only the complete events would make the source look faster than it was. Invalid when no event
 * is complete.
 */
export function laneObservation(observations: readonly Observation[]): Observation | undefined {
  if (observations.length === 0) return undefined;
  const valid = observations.filter((o): o is Extract<Observation, { kind: 'valid' }> => o.kind === 'valid');
  const open = observations.filter((o): o is Extract<Observation, { kind: 'open' }> => o.kind === 'open');
  if (open.length > 0) return { kind: 'open', start: Math.min(...[...valid, ...open].map((o) => o.start)) };
  if (valid.length === 0) return { kind: 'invalid', reason: 'no complete events' };
  return {
    kind: 'valid',
    start: Math.min(...valid.map((o) => o.start)),
    end: Math.max(...valid.map((o) => o.end)),
    duration: valid.reduce((sum, o) => sum + o.duration, 0),
  };
}

export function observe(span: Pick<CompareSpan, 'start' | 'end'>, anchor: number): Observation {
  const { start, end } = span;
  if (!Number.isFinite(start)) return { kind: 'invalid', reason: 'non-finite start' };
  if (end === undefined || end === null) return { kind: 'open', start: start - anchor };
  if (!Number.isFinite(end)) return { kind: 'invalid', reason: 'non-finite end' };
  if (end < start) return { kind: 'invalid', reason: 'end before start' };
  return { kind: 'valid', start: start - anchor, end: end - anchor, duration: end - start };
}

function pairKey({ sourceId, eventKey }: Pick<CompareSpan, 'sourceId' | 'eventKey'>): string {
  return `${sourceId}\u0000${eventKey}`;
}

// Non-finite starts sort last, so they don't shift the numbering of valid attempts
function byStartThenId(a: CompareSpan, b: CompareSpan): number {
  const startA = Number.isFinite(a.start) ? a.start : Number.POSITIVE_INFINITY;
  const startB = Number.isFinite(b.start) ? b.start : Number.POSITIVE_INFINITY;
  if (startA !== startB) return startA - startB;
  return a.spanId < b.spanId ? -1 : a.spanId > b.spanId ? 1 : 0;
}
