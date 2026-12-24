import { DASH, formatPercent, formatSigned, formatValue } from './format.ts';
import type { MatchedRuns, Observation } from './matching.ts';
import type { CompareGroup, CompareSource } from './model.ts';
import { orderRows, type CompareOrder } from './order.ts';
import { fitDomain, type Domain } from './scale.ts';
import type { CompareMode, CompareSelection } from './selection.ts';
import type { Stats } from './stats.ts';
import { summarizeRow, type RowSummary } from './summary.ts';

export interface CompareOptions {
  order: CompareOrder;
  /** Seconds per value unit (0.001 for milliseconds). */
  unitSeconds: number;
  /** Singular noun for a run in messages, e.g. "order". */
  noun: string;
  groups: readonly CompareGroup[];
  sources: readonly CompareSource[];
}

export interface ResolvedGroup {
  name: 'A' | 'B';
  /** Label of the preset holding exactly these runs, or `null` for a custom selection. */
  label: string | null;
  /** Runs that are summarized: known, anchored and not the selected run. */
  runIds: readonly string[];
  noAnchor: number;
  unknown: number;
  /** The selected run was taken out of this group. */
  excludesRun: boolean;
}

export interface Cell {
  text: string;
  tone?: 'alert' | 'fast' | 'up' | 'down' | 'muted';
  title?: string;
}

export interface RowLayout {
  key: string;
  index: number;
  label: string;
  sourceId: string;
  sourceLabel: string;
  color?: string;
  a: RowSummary | null;
  b: RowSummary | null;
  /** The selected run's observation in Individual mode; `null` when absent or in other modes. */
  actual: Observation | null;
  /**
   * Where an open `actual` (no end) is drawn to, as in the timeline: the start of the run's next event of the same
   * source; `null` for the plot end. Only for drawing: an open span is never a sample or a duration.
   */
  openEnd: number | null;
  /** Individual mode: the run took longer than the A P50 (beyond the "same" tolerance), or has an extra step. Red. */
  alert: boolean;
  /** Individual mode: the run took less than the A P50, or skipped a usual step. Green. */
  fast: boolean;
  /** Why the row can't be compared, e.g. "Absent in run". */
  status: string | null;
  cells: readonly Cell[];
}

/**
 * All events of one source, like a timeline track: collapsed, they share one line; open, each event gets its own row.
 * `total` holds the source's values per run (summed durations of its events).
 */
export interface LaneLayout {
  key: string;
  sourceId: string;
  total: RowLayout;
  rows: readonly RowLayout[];
}

export interface CompareLayout {
  mode: CompareMode;
  /** Set when the selection can't be shown yet; the rows are then empty. */
  prompt: string | null;
  a: ResolvedGroup | null;
  b: ResolvedGroup | null;
  run: { id: string; label: string } | null;
  columns: readonly string[];
  /** Sources in display order. */
  lanes: readonly LaneLayout[];
  /** Every event row, lane by lane. */
  rows: readonly RowLayout[];
  domain: Domain;
  warnings: readonly string[];
}

const COLUMNS: Readonly<Record<CompareMode, readonly string[]>> = {
  aggregate: ['Min', 'P5', 'P50', 'P95', 'Max', 'Mean'],
  individual: ['Actual', 'P50', 'vs P50'],
  groups: ['A P50', 'B P50', 'Change'],
};

/** Aggregate columns: duration statistics with what each one means. */
const AGGREGATE_STATS: readonly [keyof Stats, (noun: string) => string][] = [
  ['min', (noun) => `Shortest ${noun}`],
  ['p05', (noun) => `5% of ${noun}s take less`],
  ['p50', (noun) => `Half of the ${noun}s take less, half take more`],
  ['p95', (noun) => `95% of ${noun}s take less`],
  ['max', (noun) => `Longest ${noun}`],
  ['mean', () => 'Average'],
];

export function runLabel(matched: MatchedRuns, runId: string): string {
  return matched.runs.get(runId)?.label ?? runId;
}

export function resolveGroup(
  matched: MatchedRuns,
  ids: readonly string[],
  presets: readonly CompareGroup[],
  name: 'A' | 'B',
  exclude: string | null = null,
): ResolvedGroup {
  const unique = [...new Set(ids)];
  const known = unique.filter((id) => matched.runs.has(id));
  const anchored = known.filter((id) => !matched.noAnchor.has(id));
  const preset = presets.find((group) => sameSet(group.runIds, unique));
  return {
    name,
    label: preset?.label ?? null,
    runIds: anchored.filter((id) => id !== exclude),
    noAnchor: known.length - anchored.length,
    unknown: unique.length - known.length,
    excludesRun: exclude !== null && anchored.includes(exclude),
  };
}

/** Everything the active mode shows: rows in display order, their columns, alerts, the time domain and warnings. */
export function composeCompare(matched: MatchedRuns, selection: CompareSelection, options: CompareOptions): CompareLayout {
  const { mode } = selection;
  const { noun, groups: presets } = options;
  const runId = mode === 'individual' ? selection.run : null;
  const a = resolveGroup(matched, selection.groupA, presets, 'A', runId);
  const b = mode === 'groups' ? resolveGroup(matched, selection.groupB, presets, 'B') : null;
  const run = runId !== null && matched.runs.has(runId) ? { id: runId, label: runLabel(matched, runId) } : null;
  const base = { mode, a, b, run, columns: COLUMNS[mode], lanes: [], rows: [], domain: fitDomain([], options.unitSeconds) };

  const prompt = selectionPrompt(matched, mode, a, b, runId, noun);
  if (prompt !== null) return { ...base, prompt, warnings: [] };

  const involved = [...a.runIds, ...(b?.runIds ?? []), ...(runId === null ? [] : [runId])];
  const observed = (key: string): boolean => involved.some((id) => matched.observations.get(id)?.has(key));
  const sources = new Map(options.sources.map((source) => [source.id, source]));
  const rowLayout = (key: string, index: number, label: string, sourceId: string): RowLayout => {
    const source = sources.get(sourceId);
    const rowA = summarizeRow(matched, key, a.runIds);
    const rowB = b === null ? null : summarizeRow(matched, key, b.runIds);
    const actual = runId === null ? null : (matched.observations.get(runId)?.get(key) ?? null);
    const openEnd = actual?.kind === 'open' && runId !== null ? nextStart(matched, runId, sourceId, actual.start) : null;
    return {
      key,
      index,
      label,
      sourceId,
      sourceLabel: source?.label ?? sourceId,
      ...(source?.color !== undefined && { color: source.color }),
      a: rowA,
      b: rowB,
      actual,
      openEnd,
      ...rowCells(mode, rowA, rowB, actual, options),
    };
  };
  const rowsByKey = new Map(matched.rows.filter((row) => observed(row.key)).map((row) => [row.key, row]));
  const lanes = matched.lanes.flatMap((lane): LaneLayout[] => {
    const laneRows = lane.rowKeys.flatMap((key) => {
      const row = rowsByKey.get(key);
      return row === undefined ? [] : [rowLayout(row.key, row.index, row.label, row.sourceId)];
    });
    if (laneRows.length === 0) return [];
    const total = rowLayout(lane.key, lane.index, sources.get(lane.sourceId)?.label ?? lane.sourceId, lane.sourceId);
    return [{ key: lane.key, sourceId: lane.sourceId, total, rows: orderRows(laneRows, options.order) }];
  });
  const ordered = orderRows(
    lanes.map((lane) => ({ index: lane.total.index, a: lane.total.a, lane })),
    options.order,
  ).map(({ lane }) => lane);
  const rows = ordered.flatMap((lane) => lane.rows);

  return {
    ...base,
    prompt: null,
    lanes: ordered,
    rows,
    domain: withOpenTail(
      fitDomain(rows.flatMap((row) => rowMarks(mode, row)), options.unitSeconds),
      ordered.some((lane) => [lane.total, ...lane.rows].some((row) => row.actual?.kind === 'open' && row.openEnd === null)),
    ),
    warnings: warnings(matched, selection, a, b, run, noun),
  };
}

/** At least half of the group's runs have the event, so its median duration is not zero. */
export function isUsualEvent(summary: Pick<RowSummary, 'present' | 'eligible'>): boolean {
  return summary.present * 2 >= summary.eligible;
}

/** Within this share of the median duration, a run counts as taking about the same time. */
export const SAME_TOLERANCE = 0.05;

export type Comparison = 'longer' | 'shorter' | 'same';

export function compareToMedian(actual: number, median: number): Comparison {
  const delta = actual - median;
  if (Math.abs(delta) <= SAME_TOLERANCE * Math.abs(median)) return 'same';
  return delta > 0 ? 'longer' : 'shorter';
}

function selectionPrompt(
  matched: MatchedRuns,
  mode: CompareMode,
  a: ResolvedGroup,
  b: ResolvedGroup | null,
  runId: string | null,
  noun: string,
): string | null {
  if (mode === 'aggregate') return a.runIds.length < 2 ? `Select at least 2 ${noun}s` : null;
  if (mode === 'groups') {
    return a.runIds.length < 1 || (b?.runIds.length ?? 0) < 1 ? `Select at least 1 ${noun} in each group` : null;
  }
  if (runId === null || !matched.runs.has(runId)) return `Pick ${withArticle(noun)} to compare against group A`;
  if (matched.noAnchor.has(runId)) return `${runLabel(matched, runId)} has no anchor time and can't be plotted`;
  return null;
}

function rowCells(
  mode: CompareMode,
  a: RowSummary,
  b: RowSummary | null,
  actual: Observation | null,
  { unitSeconds, noun }: CompareOptions,
): Pick<RowLayout, 'cells' | 'alert' | 'fast' | 'status'> {
  const format = (value: number): string => formatValue(value * unitSeconds);
  const median = (stats: Stats | null): Cell => (stats ? { text: format(stats.p50) } : { text: DASH, tone: 'muted' });

  if (mode === 'aggregate') {
    const duration = a.duration;
    return {
      cells: AGGREGATE_STATS.map(([key, title]): Cell =>
        duration === null ? { text: DASH, tone: 'muted' } : { text: format(duration[key]), title: title(noun) },
      ),
      alert: false,
      fast: false,
      status: duration === null ? 'No complete spans' : null,
    };
  }

  if (mode === 'individual') {
    const baseline = a.duration;
    const usual = isUsualEvent(a);
    const status = actual === null ? 'Absent in run' : baseline === null ? 'No baseline' : null;
    // Coloured by direction against the P50, beyond the "about the same" tolerance. An extra step adds its whole
    // duration and a skipped one saves the P50, so they count as longer and shorter
    const comparison: Comparison | null =
      baseline === null
        ? null
        : actual?.kind === 'valid'
          ? usual
            ? compareToMedian(actual.duration, baseline.p50)
            : 'longer'
          : actual === null && usual
            ? 'shorter'
            : null;
    const alert = comparison === 'longer';
    const fast = comparison === 'shorter';
    const tone = alert ? { tone: 'alert' as const } : fast ? { tone: 'fast' as const } : {};
    const presence = `In ${a.present} of ${a.eligible} ${noun}s of group A`;
    const actualCell: Cell =
      actual === null
        ? { text: 'Absent', tone: 'muted' }
        : actual.kind === 'valid'
          ? { text: format(actual.duration), ...tone }
          : actual.kind === 'open'
            ? { text: 'No end', tone: 'muted', title: 'Started, but has no end: not compared' }
            : { text: 'Invalid', tone: 'muted', title: actual.reason };
    // Against the median: an event fewer than half of the runs have has a median of zero, so extra and skipped steps
    // count in full and the rows add up to the lane total
    let versus: Cell = { text: DASH, tone: 'muted' };
    if (actual?.kind === 'valid' && baseline !== null && !usual) {
      versus = { text: formatSigned(actual.duration * unitSeconds), title: `Extra step: ${presence.toLowerCase()}`, ...tone };
    } else if (actual?.kind === 'valid' && baseline !== null) {
      versus = {
        text: compareToMedian(actual.duration, baseline.p50) === 'same' ? 'same' : formatPercent(actual.duration - baseline.p50, baseline.p50),
        title: `${formatSigned((actual.duration - baseline.p50) * unitSeconds)} vs P50 of group A`,
        ...tone,
      };
    } else if (actual === null && baseline !== null) {
      versus = usual
        ? { text: formatSigned(-baseline.p50 * unitSeconds), title: `Skipped step: ${presence.toLowerCase()}`, ...tone }
        : { text: 'same', tone: 'muted', title: `${presence}: like most, this ${noun} has none` };
    }
    const medianCell: Cell =
      baseline === null
        ? { text: DASH, tone: 'muted' }
        : usual
          ? { text: format(baseline.p50), title: `P50: half of the ${noun}s in group A take less, half take more` }
          : { text: 'none', tone: 'muted', title: `Fewer than half of the ${noun}s in group A have this step. ${presence}; ${format(baseline.p50)} when it happens` };
    return { cells: [actualCell, medianCell, versus], alert, fast, status };
  }

  const statA = a.duration;
  const statB = b?.duration ?? null;
  const absent: Cell = { text: 'Absent', tone: 'muted' };
  const status = statA === null && statB === null ? 'No complete spans' : statA === null ? 'Absent in A' : statB === null ? 'Absent in B' : null;
  let change: Cell = { text: DASH, tone: 'muted' };
  if (statA !== null && statB !== null) {
    const delta = statB.p50 - statA.p50;
    const text = formatSigned(delta * unitSeconds);
    change = { text, title: formatPercent(delta, statA.p50), ...(text !== '0:00' && { tone: delta > 0 ? 'up' : 'down' }) };
  }
  return {
    cells: [statA === null ? absent : median(statA), statB === null ? absent : median(statB), change],
    alert: false,
    fast: false,
    status,
  };
}

/** As the timeline: past the last mark, so an event without an end that starts last still has a length. */
const OPEN_TAIL = 0.1;

function withOpenTail(domain: Domain, open: boolean): Domain {
  return open ? { ...domain, max: domain.max + (domain.max - domain.min) * OPEN_TAIL } : domain;
}

/** Start of the run's next event of the source after `start`, or `null` when there is none. */
function nextStart(matched: MatchedRuns, runId: string, sourceId: string, start: number): number | null {
  const keys = matched.lanes.find((lane) => lane.sourceId === sourceId)?.rowKeys ?? [];
  const observations = matched.observations.get(runId);
  const later = keys.flatMap((key) => {
    const observation = observations?.get(key);
    return observation !== undefined && observation.kind !== 'invalid' && observation.start > start ? [observation.start] : [];
  });
  return later.length === 0 ? null : Math.min(...later);
}

/** Times the fitted axis must show: every drawn mark. Aggregate's spread line runs from the P5 start to the P95 end. */
function rowMarks(mode: CompareMode, { a, b, actual }: RowLayout): number[] {
  const extent = (summary: RowSummary | null): number[] =>
    summary?.start && summary.end ? [summary.start.p05, summary.start.p50, summary.end.p50, summary.end.p95] : [];
  const medians = (summary: RowSummary | null): number[] =>
    summary?.start && summary.end ? [summary.start.p50, summary.end.p50] : [];
  if (mode === 'aggregate') return extent(a);
  if (mode === 'groups') return [...medians(a), ...medians(b)];
  const own = actual?.kind === 'valid' ? [actual.start, actual.end] : actual?.kind === 'open' ? [actual.start] : [];
  return [...medians(a), ...own];
}

function warnings(
  matched: MatchedRuns,
  selection: CompareSelection,
  a: ResolvedGroup,
  b: ResolvedGroup | null,
  run: { id: string; label: string } | null,
  noun: string,
): string[] {
  const plural = (count: number): string => `${count} ${noun}${count === 1 ? '' : 's'}`;
  const result: string[] = [];
  for (const group of [a, b]) {
    if (group === null) continue;
    if (group.noAnchor > 0) result.push(`${plural(group.noAnchor)} in ${group.name} ${group.noAnchor === 1 ? 'has' : 'have'} no anchor time and ${group.noAnchor === 1 ? 'is' : 'are'} excluded`);
    if (group.unknown > 0) result.push(`${plural(group.unknown)} selected in ${group.name} ${group.unknown === 1 ? 'is' : 'are'} not in the data`);
  }
  if (b !== null) {
    const inB = new Set(selection.groupB);
    const shared = new Set(selection.groupA.filter((id) => inB.has(id))).size;
    if (shared > 0) result.push(`Groups overlap: ${plural(shared)} are in both A and B`);
  }
  if (run !== null && a.runIds.length === 0) {
    result.push(`Group A has no other ${noun}s, so there is no baseline: add ${noun}s to A`);
  }
  if (matched.ordinalMatching) {
    result.push('Repeated events are matched by order (#1, #2…): a skipped attempt can shift the matching');
  }
  return result;
}

/** "an order", "a run". */
export function withArticle(noun: string): string {
  return `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((id) => set.has(id));
}
