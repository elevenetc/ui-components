import { describe, expect, it } from 'vitest';
import { formatAxis, formatPercent, formatSigned, formatValue } from './format.ts';

describe('formatValue', () => {
  it('formats minutes and hours', () => {
    expect(formatValue(918)).toBe('15:18');
    expect(formatValue(45)).toBe('0:45');
    expect(formatValue(3725)).toBe('1:02:05');
  });

  it('rounds to whole seconds for display', () => {
    expect(formatValue(44.6)).toBe('0:45');
  });

  it('uses milliseconds below a second', () => {
    expect(formatValue(0.25)).toBe('250 ms');
    expect(formatValue(-0.25)).toBe('\u2212250 ms');
  });

  it('keeps negative offsets', () => {
    expect(formatValue(-90)).toBe('\u22121:30');
    expect(formatValue(0)).toBe('0:00');
  });
});

describe('formatSigned', () => {
  it('prefixes the sign', () => {
    expect(formatSigned(180)).toBe('+3:00');
    expect(formatSigned(-180)).toBe('\u22123:00');
    expect(formatSigned(0)).toBe('0:00');
    expect(formatSigned(0.2)).toBe('+200 ms');
  });
});

describe('formatPercent', () => {
  it('rounds to an integer with a sign', () => {
    expect(formatPercent(1020, 900)).toBe('+113%');
    expect(formatPercent(3, 45)).toBe('+7%');
    expect(formatPercent(-3, 45)).toBe('\u22127%');
    expect(formatPercent(0.1, 1000)).toBe('0%');
  });

  it('shows an em dash for a zero base', () => {
    expect(formatPercent(10, 0)).toBe('\u2014');
  });
});

describe('formatAxis', () => {
  it('uses the clock format of the values', () => {
    expect(formatAxis(0)).toBe('0:00');
    expect(formatAxis(300)).toBe('5:00');
    expect(formatAxis(-300)).toBe('\u22125:00');
    expect(formatAxis(3600)).toBe('1:00:00');
    expect(formatAxis(0.5)).toBe('0:00.5');
  });
});
