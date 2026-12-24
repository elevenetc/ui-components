const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
const DECIMAL_STEPS = [1, 2, 5, 10];
// Clock-friendly steps between a second and a day, so labels land on round minutes and hours
const CLOCK_STEPS = [1, 2, 5, 10, 15, 30, MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE,
  HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY];

export interface TickWindow {
  step: number;
  /** Covered offset range, inclusive. */
  from: number;
  to: number;
}

/** Smallest round duration (seconds) that is at least `minSeconds`: 1-2-5 below a second and above a day, clock steps between. */
export function niceStep(minSeconds: number): number {
  if (minSeconds < 1) return decimalStep(minSeconds);
  if (minSeconds <= DAY) return CLOCK_STEPS.find((step) => step >= minSeconds)!;
  return decimalStep(minSeconds / DAY) * DAY;
}

function decimalStep(min: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(min));
  return DECIMAL_STEPS.map((multiple) => multiple * magnitude).find((step) => step >= min * (1 - 1e-9))!;
}

/**
 * Tick step in value units, so labels are at least `minSpacingPx` apart.
 * @param unitSeconds seconds per value unit (1 for seconds, 0.001 for milliseconds)
 */
export function tickStep(span: number, contentPx: number, minSpacingPx: number, unitSeconds: number): number {
  if (contentPx <= 0) return span;
  return niceStep(((span / contentPx) * minSpacingPx * unitSeconds)) / unitSeconds;
}

/** Ticks at multiples of `step` within `[from, to]` and the timeline `[0, span]`. */
export function ticksIn(span: number, { step, from, to }: TickWindow): number[] {
  const first = Math.max(0, Math.ceil(from / step - 1e-9));
  // The epsilon keeps a tick exactly at the end despite float division (e.g. 0.3 / 0.1)
  const last = Math.floor(Math.min(span, to) / step + 1e-9);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => (first + index) * step);
}

/** Whether the rendered window still has the right step and covers the visible range. */
export function coversVisible(window: TickWindow | null, step: number, visibleFrom: number, visibleTo: number): boolean {
  return window !== null && window.step === step && window.from <= visibleFrom && window.to >= visibleTo;
}

/** Ticks whose label runs past the ruler's right edge (1 = hidden). Rects in ruler px. */
export function overflowingTicks(rights: readonly number[], rulerWidthPx: number): Uint8Array {
  return Uint8Array.from(rights, (right) => (right > rulerWidthPx + 0.5 ? 1 : 0));
}
