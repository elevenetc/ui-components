import { formatDuration, type TickFormatter } from './format.ts';
import type { TimelineItem, TimelineLayout, TimelineTick } from './model.ts';

export interface TimelineHtml {
  bar: string;
  ruler: string;
}

/**
 * Pure layout -> HTML strings. Shared by client rendering and (later) SSR.
 * Bar and ruler are separate because they live in separate, scroll-synced viewports.
 */
export function renderTimelineHtml(layout: TimelineLayout, formatTick: TickFormatter = formatDuration): TimelineHtml {
  const { origin, span, items, ticks } = layout;
  const renderTick = ({ at, kind }: TimelineTick): string =>
    `<span data-tick="${kind}" style="--at:${at}">${escapeHtml(formatTick(at, origin + at))}</span>`;

  return {
    bar: `<ol data-lane style="--span:${span}">${items.map(renderItem).join('')}</ol>`,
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
