import { formatDuration, type TickFormatter } from './format.ts';
import type { TimelineItem, TimelineLayout, TimelineTick } from './model.ts';

/** Pure layout -> HTML string. Shared by client rendering and (later) SSR. */
export function renderTimelineHtml(layout: TimelineLayout, formatTick: TickFormatter = formatDuration): string {
  const { origin, span, items, ticks } = layout;
  const renderTick = ({ at, kind }: TimelineTick): string =>
    `<span data-tick="${kind}" style="--at:${at}">${escapeHtml(formatTick(at, origin + at))}</span>`;

  return (
    `<div data-timeline style="--span:${span}">` +
    `<div data-track><ol data-lane>${items.map(renderItem).join('')}</ol></div>` +
    `<div data-ruler aria-hidden="true">${ticks.map(renderTick).join('')}</div>` +
    `</div>`
  );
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
