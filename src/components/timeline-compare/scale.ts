export interface Domain {
  min: number;
  max: number;
}

// Room after the last mark, so a bar ending at the domain edge isn't flush with the frame
const FIT_PAD = 0.02;

/**
 * Elapsed-time domain covering zero and every mark, plus a small pad. Not rounded to a tick step: the axis ends just
 * after the last mark, so it never runs on to a time nothing reaches.
 * @param unitSeconds seconds per value unit
 */
export function fitDomain(values: readonly number[], unitSeconds: number): Domain {
  const finite = values.filter(Number.isFinite);
  const low = Math.min(0, ...finite);
  const high = Math.max(0, ...finite);
  // Coincident times have no range: fall back to one second
  const span = high - low || 1 / unitSeconds;
  return {
    min: low < 0 ? low - span * FIT_PAD : 0,
    max: Math.max(high, low + span) + span * FIT_PAD,
  };
}

/** Multiples of `step` within `[min, max]`. */
export function ticksBetween(min: number, max: number, step: number): number[] {
  if (!(step > 0)) return [];
  const first = Math.ceil(min / step - 1e-9);
  const last = Math.floor(max / step + 1e-9);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => (first + index) * step);
}
