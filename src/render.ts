import type { TimelineItem, TimelineLayout } from './model.ts';

/** Pure layout -> HTML string. Shared by client rendering and (later) SSR. */
export function renderTimelineHtml({ span, items }: TimelineLayout): string {
  return (
    `<div data-track>` +
    `<ol data-lane style="--span:${span}">${items.map(renderItem).join('')}</ol>` +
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
