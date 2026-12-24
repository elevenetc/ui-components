import { escapeHtml } from '../../shared/html.ts';
import { isUsualEvent, withArticle, type Cell, type CompareLayout, type LaneLayout, type RowLayout } from './compare.ts';
import { formatAxis, formatValue } from './format.ts';
import type { CompareRun } from './model.ts';
import type { Domain } from './scale.ts';
import type { CompareMode } from './selection.ts';
import type { RowSummary } from './summary.ts';

export interface RenderOptions {
  unitSeconds: number;
  noun: string;
}

export function renderWarningsHtml(warnings: readonly string[]): string {
  return warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('');
}

export function renderColumnsHtml(columns: readonly string[]): string {
  return columns.map((column) => `<span data-column>${escapeHtml(column)}</span>`).join('');
}

/**
 * Ruler labels at absolute times; positions are offsets from the domain start. A label within `endRoom` (time units)
 * of the domain end sits left of its tick, so it isn't cut under the value columns.
 */
export function renderTicksHtml(ticks: readonly number[], domain: Domain, unitSeconds: number, endRoom = 0): string {
  return ticks
    .map(
      (at) =>
        `<span data-tick${at === domain.min ? ' data-start' : ''}${domain.max - at < endRoom ? ' data-end' : ''} style="--x0:${at - domain.min}">${escapeHtml(formatAxis(at * unitSeconds))}</span>`,
    )
    .join('');
}

export interface RowsHtmlOptions extends RenderOptions {
  /** Source IDs of the lanes shown one row per event. */
  openLanes: ReadonlySet<string>;
}

/**
 * Lane by lane, like timeline tracks. A source with several events is one line with all of them until it is opened;
 * then a header with the source totals and one row per event. A source with a single event is just that event's row.
 */
export function renderRowsHtml(layout: CompareLayout, options: RowsHtmlOptions): string {
  const eventRow = (row: RowLayout, child: boolean): string => renderRowHtml(layout, row, { child }, options);
  return layout.lanes
    .map((lane) => {
      if (lane.rows.length === 1) return eventRow(lane.rows[0]!, false);
      const open = options.openLanes.has(lane.sourceId);
      return renderRowHtml(layout, lane.total, { lane, open }, options) + (open ? lane.rows.map((row) => eventRow(row, true)).join('') : '');
    })
    .join('');
}

type RowKind = { child: boolean } | { lane: LaneLayout; open: boolean };

function renderRowHtml(layout: CompareLayout, row: RowLayout, kind: RowKind, options: RenderOptions): string {
  const { mode, domain } = layout;
  const key = escapeHtml(row.key);
  const color = row.color === undefined ? '' : ` style="--row-color:${escapeHtml(row.color)}"`;
  const tags = mode === 'groups' ? `<span data-tags aria-hidden="true"><span>A</span><span>B</span></span>` : '';
  const lane = 'lane' in kind ? kind.lane : null;
  const open = 'lane' in kind && kind.open;
  // An open lane is a header: its events have their own rows below
  const marks =
    lane === null
      ? renderMarksHtml(mode, row, domain, options)
      : open
        ? ''
        : lane.rows.map((child) => renderMarksHtml(mode, child, domain, options, true)).join('');
  const child = 'child' in kind && kind.child;
  const attributes = lane !== null ? ` data-lane="${escapeHtml(lane.sourceId)}"` : child ? ' data-child' : '';
  const name =
    lane === null
      ? `<span data-row-name title="${escapeHtml(`${row.label} (${row.sourceLabel})`)}">${escapeHtml(row.label)}</span>`
      : `<span data-row-name title="${escapeHtml(row.label)}">${escapeHtml(row.label)}</span>`;
  return (
    `<div data-row data-key="${key}"${attributes}${color} tabindex="0"` +
    `${lane === null ? '' : ` role="button" aria-expanded="${open}"`} aria-label="${escapeHtml(lane === null ? rowAriaLabel(layout, row) : laneAriaLabel(layout, lane))}">` +
    // The source colour is on the lane's triangle; a source with a single event has no triangle, so it gets a dot.
    // An event of an open lane has neither: the lane header above already shows the colour
    `<div data-row-label>${lane !== null ? '<span data-chevron aria-hidden="true"></span>' : child ? '' : '<span data-dot aria-hidden="true"></span>'}${name}${tags}</div>` +
    `<div data-plot aria-hidden="true">${marks}</div>` +
    `<div data-cells>${row.cells.map(renderCellHtml).join('')}</div>` +
    `</div>`
  );
}

function renderCellHtml(cell: Cell): string {
  return (
    `<span data-cell${cell.tone === undefined ? '' : ` data-tone="${cell.tone}"`}` +
    `${cell.title === undefined ? '' : ` title="${escapeHtml(cell.title)}"`}>${escapeHtml(cell.text)}</span>`
  );
}

function laneAriaLabel(layout: CompareLayout, lane: LaneLayout): string {
  const count = (flag: 'alert' | 'fast', text: string): string => {
    const n = lane.rows.filter((row) => row[flag]).length;
    return n > 0 ? `, ${n} ${text}` : '';
  };
  return `${rowAriaLabel(layout, lane.total, 'total')}, ${lane.rows.length} events${count('alert', 'longer than P50')}${count('fast', 'shorter than P50')}`;
}

function rowAriaLabel(layout: CompareLayout, row: RowLayout, suffix = ''): string {
  const cells = layout.columns.map((column, index) => `${column} ${row.cells[index]!.text}`).join(', ');
  const alert = row.alert ? ', longer than P50' : row.fast ? ', shorter than P50' : '';
  const status = row.status === null ? '' : `, ${row.status}`;
  return `${row.label}${suffix === '' ? '' : ` ${suffix}`}: ${cells}${alert}${status}`;
}

const span = (from: number, to: number, domain: Domain): string => `--x0:${from - domain.min};--x1:${to - domain.min}`;

/** From the P5 start to the P95 end. */
function spreadHtml(summary: RowSummary | null, domain: Domain): string {
  if (!summary?.start || !summary.end) return '';
  const low = summary.start.p05;
  const high = summary.end.p95;
  // A collapsed range is a single tick, not an invisible zero-width line
  return `<span data-whisker${low === high ? ' data-collapsed' : ''} style="${span(low, high, domain)}"></span>`;
}

/** Text inside the bar; it sticks to the plot's left edge while the bar is scrolled partly out of view. */
const barLabel = (text: string | null): string => (text === null ? '' : `<span data-bar-label>${escapeHtml(text)}</span>`);

function medianBarHtml(kind: string, summary: RowSummary | null, domain: Domain, label: (duration: number | undefined) => string | null = () => null): string {
  if (!summary?.start || !summary.end) return '';
  return `<span data-bar="${kind}" style="${span(summary.start.p50, summary.end.p50, domain)}">${barLabel(label(summary.duration?.p50))}</span>`;
}

/**
 * Marks of one event. In an event row the bars are labelled with durations; on a collapsed lane line, where all of a
 * source's events share the line, the bars have no labels and there is no spread line.
 */
function renderMarksHtml(mode: CompareMode, row: RowLayout, domain: Domain, { unitSeconds }: RenderOptions, onLane = false): string {
  const { a, b, actual } = row;
  const duration = (value: number | undefined): string | null =>
    onLane || value === undefined ? null : formatValue(value * unitSeconds);
  if (mode === 'aggregate') return (onLane ? '' : spreadHtml(a, domain)) + medianBarHtml('median', a, domain, duration);
  if (mode === 'groups') return medianBarHtml('a', a, domain, duration) + medianBarHtml('b', b, domain, duration);
  // As in Group vs group: A's P50 above, the selected run below. An extra step has no P50 (the P50 column says
  // "none"), so no A bar either
  const usual = a !== null && isUsualEvent(a);
  let own = '';
  if (actual?.kind === 'valid') {
    own = `<span data-bar="b" style="${span(actual.start, actual.end, domain)}">${barLabel(duration(actual.duration))}</span>`;
  } else if (actual?.kind === 'open') {
    // No end: drawn fading out up to the next event, as in the timeline
    own = `<span data-bar="b" data-open style="${span(actual.start, row.openEnd ?? domain.max, domain)}"></span>`;
  }
  return (usual ? medianBarHtml('a', a, domain, duration) : '') + own;
}

/** Screen-reader equivalent of the chart. */
export function renderTableHtml(layout: CompareLayout, caption: string): string {
  if (layout.rows.length === 0) return '';
  return (
    `<table><caption>${escapeHtml(caption)}</caption><thead><tr><th scope="col">Event</th>` +
    layout.columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join('') +
    `<th scope="col">Note</th></tr></thead><tbody>` +
    layout.lanes
      .flatMap((lane) => (lane.rows.length === 1 ? lane.rows : [{ ...lane.total, label: `${lane.total.label} total` }, ...lane.rows]))
      .map(
        (row) =>
          `<tr><th scope="row">${escapeHtml(row.label)}</th>${row.cells.map((cell) => `<td>${escapeHtml(cell.text)}</td>`).join('')}` +
          `<td>${escapeHtml([row.alert ? 'Longer than P50 of A' : row.fast ? 'Shorter than P50 of A' : '', row.status ?? ''].filter(Boolean).join('; '))}</td></tr>`,
      )
      .join('') +
    `</tbody></table>`
  );
}

export function renderRunOptionsHtml(runs: readonly CompareRun[], noun: string): string {
  return (
    `<option value="">Pick ${escapeHtml(withArticle(noun))}…</option>` +
    runs.map((run) => `<option value="${escapeHtml(run.runId)}">${escapeHtml(run.label ?? run.runId)}</option>`).join('')
  );
}

export interface PickerPreset {
  id: string;
  label: string;
  count: number;
  active: boolean;
}

export function renderPresetsHtml(presets: readonly PickerPreset[]): string {
  return presets
    .map(
      ({ id, label, count, active }) =>
        `<button type="button" data-preset="${escapeHtml(id)}" data-ui-field aria-pressed="${active}">${escapeHtml(label)} <span>${count}</span></button>`,
    )
    .join('');
}

/** Checkbox list of runs; `other` marks runs that are also in the other group. */
export function renderPickerListHtml(
  runs: readonly CompareRun[],
  selected: ReadonlySet<string>,
  other: { name: string; ids: ReadonlySet<string> } | null,
): string {
  if (runs.length === 0) return `<li data-picker-empty>No matches</li>`;
  return runs
    .map((run) => {
      const id = escapeHtml(run.runId);
      const also = other?.ids.has(run.runId) ? `<span data-also title="Also in group ${other.name}">${other.name}</span>` : '';
      const noAnchor = run.anchor === null ? `<span data-also title="No anchor time: excluded">no anchor</span>` : '';
      return `<li><label><input type="checkbox" value="${id}"${selected.has(run.runId) ? ' checked' : ''}><span>${escapeHtml(run.label ?? run.runId)}</span>${also}${noAnchor}</label></li>`;
    })
    .join('');
}
