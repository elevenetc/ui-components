import { formatDuration, type TickFormatter } from './format.ts';
import type { TimelineItem, TimelineLayout, TimelineTick, TrackLayout } from './model.ts';

export interface TimelineHtml {
  /** One fixed frame + scroller per track, stacked. */
  bars: string;
  ruler: string;
}

/**
 * Pure layout -> HTML strings. Shared by client rendering and (later) SSR.
 * Bars and ruler are separate because each lives in its own scroll-synced viewport.
 */
export function renderTimelineHtml(layout: TimelineLayout, formatTick: TickFormatter = formatDuration): TimelineHtml {
  const { origin, span, tracks, ticks } = layout;
  const renderTick = ({ at, kind }: TimelineTick): string =>
    `<span data-tick="${kind}" style="--at:${at}">${escapeHtml(formatTick(at, origin + at))}</span>`;
  const renderBar = ({ label, items }: TrackLayout): string =>
    `<div data-bar-frame><div data-bar-viewport><div data-bar-content>` +
    `<ol data-lane style="--span:${span}"${label === undefined ? '' : ` aria-label="${escapeHtml(label)}"`}>` +
    `${items.map(renderItem).join('')}</ol>` +
    `</div></div></div>`;

  return {
    bars: tracks.map(renderBar).join(''),
    ruler: `<div data-ruler style="--span:${span}" aria-hidden="true">${ticks.map(renderTick).join('')}</div>`,
  };
}

function renderItem({ name, start, end }: TimelineItem): string {
  const label = escapeHtml(name);
  return (
    `<li data-timeline-node title="${label}" style="--start:${start};--end:${end}">` +
    `<span data-label>${label}</span>` +
    `</li>`
  );
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]!);
}
