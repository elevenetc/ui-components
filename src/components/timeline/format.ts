/**
 * Formats a time: node start/end and ruler ticks.
 * @param offset time since the earliest start
 * @param value absolute time as passed in the nodes
 */
export type TimeFormatter = (offset: number, value: number) => string;

/** Default formatter: treats values as seconds -> `m:ss`, `h:mm:ss`, with up to 3 fractional digits. */
export function formatDuration(offset: number): string {
  // Integer milliseconds avoid float noise such as 0.1 + 0.2
  const totalMs = Math.round(offset * 1000);
  const totalSeconds = Math.floor(totalMs / 1000);
  const fractionMs = totalMs % 1000;

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const fraction = fractionMs === 0 ? '' : `.${String(fractionMs).padStart(3, '0').replace(/0+$/, '')}`;
  const secondsPart = `${pad(seconds)}${fraction}`;
  return hours > 0 ? `${hours}:${pad(minutes)}:${secondsPart}` : `${minutes}:${secondsPart}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
