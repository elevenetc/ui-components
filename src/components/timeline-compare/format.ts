import { formatDuration } from '../timeline/format.ts';

const MINUS = '\u2212';
export const DASH = '\u2014';

/**
 * Value column format, from seconds: `m:ss`, `h:mm:ss` for long values, milliseconds below a second.
 * Rounded for display only.
 */
export function formatValue(seconds: number): string {
  const sign = seconds < 0 ? MINUS : '';
  const abs = Math.abs(seconds);
  if (abs > 0 && abs < 1) {
    const ms = Math.round(abs * 1000);
    return ms === 1000 ? `${sign}0:01` : `${ms === 0 ? '' : sign}${ms} ms`;
  }
  const rounded = Math.round(abs);
  return `${rounded === 0 ? '' : sign}${formatDuration(rounded)}`;
}

/** Signed difference: `+3:00`, `−0:12`; `0:00` when it rounds to nothing. */
export function formatSigned(seconds: number): string {
  const text = formatValue(Math.abs(seconds));
  if (text === '0:00' || text === '0 ms') return text;
  return `${seconds < 0 ? MINUS : '+'}${text}`;
}

/** `100 × delta / base`, rounded to an integer; an em dash when the base is zero (no infinite percentage). */
export function formatPercent(delta: number, base: number): string {
  if (base === 0) return DASH;
  const percent = Math.round((100 * delta) / base);
  if (percent === 0) return '0%';
  return `${percent < 0 ? MINUS : '+'}${Math.abs(percent)}%`;
}

/** Ruler labels, in the same clock format as the values: `10:00`, `1:00:00`, `0:00.5` for sub-second steps. */
export function formatAxis(seconds: number): string {
  const abs = Math.abs(seconds);
  return `${seconds < 0 && abs > 0 ? MINUS : ''}${formatDuration(abs)}`;
}
