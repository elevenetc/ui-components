import { isSafeCssColor } from '../../shared/color.ts';

/** One event of a run, e.g. "Cooking" of an order. */
export interface CompareSpan {
  /** Unique within its run. */
  spanId: string;
  /** Who did it, e.g. the restaurant or courier service; rows are coloured by source. */
  sourceId: string;
  /** Stable semantic identifier: spans with the same source and key are compared with each other. */
  eventKey: string;
  label: string;
  /** Stable step or attempt ID, e.g. a retry number. Without it, repeated events are matched by their order. */
  occurrenceKey?: string;
  /** Absolute time, in the same units and clock as the run's `anchor`. */
  start: number;
  /** Missing or `null`: the event has no end. Drawn, never compared. */
  end?: number | null;
}

/** One instance of a workflow, e.g. an order. */
export interface CompareRun {
  runId: string;
  /** Shown in pickers and lists; defaults to `runId`. */
  label?: string;
  /** All runs must belong to the same workflow. */
  workflowId?: string;
  /** Time every offset is measured from (e.g. checkout). A run without it can't be placed and is excluded. */
  anchor: number | null;
  events: readonly CompareSpan[];
}

export interface CompareSource {
  id: string;
  label?: string;
  /** CSS colour of the source's bars. */
  color?: string;
}

/** Named run selection offered in the group pickers, e.g. "Before" and "After". */
export interface CompareGroup {
  id: string;
  label: string;
  runIds: readonly string[];
}

export interface NormalizedRuns {
  /** Input order; one run per ID, one span per span ID. */
  runs: readonly CompareRun[];
  /** Human-readable notes about records that were dropped because their duplicates disagree. */
  conflicts: readonly string[];
}

/**
 * Validates the shape of the runs and removes duplicates. Structural errors (wrong types, missing IDs, two workflows)
 * throw. Bad values (non-finite times, end before start) are kept: matching counts them as invalid observations.
 */
export function normalizeRuns(input: readonly CompareRun[]): NormalizedRuns {
  if (!Array.isArray(input)) throw new TypeError('runs must be an array');
  input.forEach(assertValidRun);
  const workflows = new Set(input.flatMap((run) => (run.workflowId === undefined ? [] : [run.workflowId])));
  if (workflows.size > 1) {
    throw new RangeError(`runs must belong to one workflow, got ${[...workflows].map((id) => JSON.stringify(id)).join(', ')}`);
  }

  const conflicts: string[] = [];
  const byId = new Map<string, CompareRun>();
  for (const run of input) {
    const first = byId.get(run.runId);
    if (first === undefined) byId.set(run.runId, run);
    else if (!sameRecord(first, run)) conflicts.push(`Run "${run.runId}": conflicting duplicate records, the first is used`);
  }

  const runs = [...byId.values()].map((run) => {
    const { events, conflicting } = dedupeSpans(run.events);
    conflicting.forEach((spanId) => conflicts.push(`Run "${run.runId}", span "${spanId}": conflicting duplicates are left out`));
    return events === run.events ? run : { ...run, events };
  });
  return { runs, conflicts };
}

export function assertValidSources(sources: readonly CompareSource[]): void {
  if (!Array.isArray(sources)) throw new TypeError('sources must be an array');
  sources.forEach((source, index) => {
    const where = `Source #${index}`;
    if (typeof source?.id !== 'string') throw new TypeError(`${where}: id must be a string`);
    if (source.label !== undefined && typeof source.label !== 'string') {
      throw new TypeError(`${where} "${source.id}": label must be a string`);
    }
    if (source.color !== undefined && !isSafeCssColor(source.color)) {
      throw new TypeError(`${where} "${source.id}": color must be a CSS colour string, got ${JSON.stringify(source.color)}`);
    }
  });
}

export function assertValidGroups(groups: readonly CompareGroup[]): void {
  if (!Array.isArray(groups)) throw new TypeError('groups must be an array');
  groups.forEach((group, index) => {
    const where = `Group #${index}`;
    if (typeof group?.id !== 'string') throw new TypeError(`${where}: id must be a string`);
    if (typeof group.label !== 'string') throw new TypeError(`${where} "${group.id}": label must be a string`);
    if (!Array.isArray(group.runIds) || group.runIds.some((id: unknown) => typeof id !== 'string')) {
      throw new TypeError(`${where} "${group.id}": runIds must be an array of strings`);
    }
  });
}

function assertValidRun(run: CompareRun, index: number): void {
  if (typeof run !== 'object' || run === null) throw new TypeError(`Run #${index}: must be an object`);
  if (typeof run.runId !== 'string' || run.runId === '') throw new TypeError(`Run #${index}: runId must be a non-empty string`);
  const where = `Run "${run.runId}"`;
  if (run.label !== undefined && typeof run.label !== 'string') throw new TypeError(`${where}: label must be a string`);
  if (run.workflowId !== undefined && typeof run.workflowId !== 'string') {
    throw new TypeError(`${where}: workflowId must be a string`);
  }
  if (run.anchor !== null && !Number.isFinite(run.anchor)) {
    throw new RangeError(`${where}: anchor must be a finite number or null, got ${String(run.anchor)}`);
  }
  if (!Array.isArray(run.events)) throw new TypeError(`${where}: events must be an array`);
  run.events.forEach((span, spanIndex) => assertValidSpan(span, `${where}, span #${spanIndex}`));
}

function assertValidSpan(span: CompareSpan, where: string): void {
  if (typeof span !== 'object' || span === null) throw new TypeError(`${where}: must be an object`);
  if (typeof span.spanId !== 'string' || span.spanId === '') throw new TypeError(`${where}: spanId must be a non-empty string`);
  for (const field of ['sourceId', 'eventKey', 'label'] as const) {
    if (typeof span[field] !== 'string') throw new TypeError(`${where} "${span.spanId}": ${field} must be a string`);
  }
  if (span.occurrenceKey !== undefined && typeof span.occurrenceKey !== 'string') {
    throw new TypeError(`${where} "${span.spanId}": occurrenceKey must be a string`);
  }
  if (typeof span.start !== 'number') throw new TypeError(`${where} "${span.spanId}": start must be a number`);
  if (span.end !== undefined && span.end !== null && typeof span.end !== 'number') {
    throw new TypeError(`${where} "${span.spanId}": end must be a number, null or missing`);
  }
}

function dedupeSpans(events: readonly CompareSpan[]): { events: readonly CompareSpan[]; conflicting: readonly string[] } {
  const byId = new Map<string, CompareSpan[]>();
  events.forEach((span) => byId.set(span.spanId, [...(byId.get(span.spanId) ?? []), span]));
  if (byId.size === events.length) return { events, conflicting: [] };
  const conflicting = [...byId].filter(([, spans]) => spans.some((span) => !sameRecord(span, spans[0]!))).map(([id]) => id);
  const kept = new Set<string>();
  const result = events.filter((span) => {
    if (conflicting.includes(span.spanId) || kept.has(span.spanId)) return false;
    kept.add(span.spanId);
    return true;
  });
  return { events: result, conflicting };
}

function sameRecord(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
