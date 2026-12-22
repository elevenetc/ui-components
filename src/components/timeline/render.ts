import { escapeHtml } from '../../shared/html.ts';
import { formatDuration, type TimeFormatter } from './format.ts';
import { durationHeat, durationRange } from './heatmap.ts';
import { itemDuration, type TimelineItem, type TimelineLayout, type TrackLayout } from './model.ts';

/** Stands in for the end time of a node without an end. */
export const OPEN_END = 'no end';

export interface TimelineHtmlOptions {
  /** Input track positions in display order (see `trackOrder`); `data-track` keeps the input position. */
  order?: readonly number[];
  /** Formats a track's total node duration (in the input's units) shown next to its subtitle. */
  formatTotal?: (duration: number) => string;
}

export interface TimelineHtml {
  /** One row per track, stacked: optional subtitle, then a fixed frame + scroller. */
  bars: string;
  /** Empty ruler; its ticks depend on the rendered width (see `renderTicksHtml`). */
  ruler: string;
}

/**
 * Pure layout -> HTML strings. Shared by client rendering and (later) SSR.
 * Bars and ruler are separate because each lives in its own scroll-synced viewport.
 */
export function renderTimelineHtml(
  layout: TimelineLayout,
  formatTime: TimeFormatter = formatDuration,
  { order = layout.tracks.map((_, index) => index), formatTotal = formatDuration }: TimelineHtmlOptions = {},
): TimelineHtml {
  const { origin, span, latest, tracks } = layout;
  const format = (offset: number): string => escapeHtml(formatTime(offset, origin + offset));
  const range = durationRange(layout);
  // Always rendered, so switching to the heatmap is a CSS-only change; rounded to keep the HTML small
  const heat = (item: TimelineItem): number =>
    range === null ? 0 : Math.round(durationHeat(itemDuration(item, latest), range) * 1000) / 1000;
  const trackTotal = (items: readonly TimelineItem[]): number =>
    items.reduce((sum, item) => sum + itemDuration(item, latest), 0);
  const renderItem = (item: TimelineItem): string => {
    const { name, index, start, end, open } = item;
    const label = escapeHtml(name);
    const from = format(start);
    // An open node's end is only where the timeline stops, not a real time: it is left blank
    const to = open ? '' : format(end);
    return (
      `<li data-timeline-node data-index="${index}"${open ? ' data-open' : ''} title="${label} (${from} – ${open ? OPEN_END : to})" ` +
      `style="--start:${start};--end:${end};--heat:${heat(item)}">` +
      `<span data-label>${label}</span>` +
      `<span data-times><span data-time="start">${from}</span><span data-time="end">${to}</span></span>` +
      `</li>`
    );
  };
  const renderBar = ({ label, subtitle, color, items }: TrackLayout, track: number): string => {
    const name = label ?? subtitle;
    const colorStyle = color === undefined ? '' : `;--track-color:${escapeHtml(color)}`;
    return (
      `<div data-track-row>` +
      (subtitle === undefined
        ? ''
        : `<div data-subtitle aria-hidden="true"><span data-subtitle-text>${escapeHtml(subtitle)}</span>` +
          `<span data-track-total title="Total duration">${escapeHtml(formatTotal(trackTotal(items)))}</span></div>`) +
      `<div data-bar-frame><div data-bar-viewport><div data-bar-content>` +
      `<ol data-lane data-track="${track}"${color === undefined ? '' : ' data-colored'} style="--span:${span}${colorStyle}"${name === undefined ? '' : ` aria-label="${escapeHtml(name)}"`}>` +
      `${items.map(renderItem).join('')}</ol>` +
      `</div></div></div>` +
      `</div>`
    );
  };

  return {
    bars: order.map((track) => renderBar(tracks[track]!, track)).join(''),
    ruler: `<div data-ruler style="--span:${span}" aria-hidden="true"></div>`,
  };
}

export interface NodeDetails {
  name: string;
  /** Formatted start and end times. */
  from: string;
  to: string;
  /** Formatted duration. */
  duration: string;
  metadata?: Readonly<Record<string, string>>;
}

/** Details panel content for the selected node: name, time range, duration and metadata in input order. */
export function renderDetailsHtml({ name, from, to, duration, metadata }: NodeDetails): string {
  const entries = Object.entries(metadata ?? {});
  const body =
    entries.length === 0
      ? `<p data-details-none>No metadata</p>`
      : `<dl data-metadata>` +
        entries.map(([key, value]) => `<div data-entry><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('') +
        `</dl>`;
  return (
    `<h3 data-details-title>${escapeHtml(name)}</h3>` +
    `<p data-details-times>${escapeHtml(from)} – ${escapeHtml(to)}` +
    `<span data-details-duration>${escapeHtml(duration)}</span></p>` +
    body
  );
}

export interface SummaryNode {
  name: string;
  /** Formatted duration. */
  duration: string;
}

export interface SummaryDetails {
  /** Formatted total time. */
  total: string;
  count: number;
  longest: SummaryNode | null;
  shortest: SummaryNode | null;
}

/** Details panel content while nothing is selected: totals and the longest/shortest node, whose name selects it. */
export function renderSummaryHtml({ total, count, longest, shortest }: SummaryDetails): string {
  const row = (key: string, value: string): string =>
    `<div data-summary-row><dt>${key}</dt><dd>${value}</dd></div>`;
  const nodeRow = (key: string, show: 'longest' | 'shortest', node: SummaryNode | null): string => {
    if (node === null) return '';
    const name = escapeHtml(node.name);
    return (
      `<div data-summary-row><dt>${key}</dt><dd>${escapeHtml(node.duration)}</dd>` +
      `<dd data-summary-name><button type="button" data-show="${show}" title="Show ${name}">${name}</button></dd></div>`
    );
  };
  return (
    `<h3 data-details-title>Timeline</h3>` +
    `<dl data-summary-list>` +
    row('Total time', escapeHtml(total)) +
    row('Items', String(count)) +
    nodeRow('Longest', 'longest', longest) +
    nodeRow('Shortest', 'shortest', shortest) +
    `</dl>`
  );
}

/** Ruler marks at the given offsets, labelled to the right of the mark. */
export function renderTicksHtml(
  ticks: readonly number[],
  origin: number,
  formatTime: TimeFormatter = formatDuration,
): string {
  return ticks.map((at) => `<span data-tick style="--at:${at}">${escapeHtml(formatTime(at, origin + at))}</span>`).join('');
}
