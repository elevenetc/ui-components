import type { RowSummary } from './summary.ts';

export type CompareOrder = 'start' | 'duration';

export const ORDERS: readonly CompareOrder[] = ['start', 'duration'];

export const ORDER_LABELS: Readonly<Record<CompareOrder, string>> = {
  start: 'Order by start',
  duration: 'Order by duration',
};

export function isOrder(value: unknown): value is CompareOrder {
  return ORDERS.includes(value as CompareOrder);
}

export interface OrderableRow {
  /** First-appearance position: the stable tie-breaker. */
  index: number;
  a: RowSummary | null;
}

/**
 * Display order. By start: ascending A median start. By duration: longest A median duration first. Rows without A
 * values (unmatched) go last; ties and unmatched rows keep the first-appearance order.
 */
export function orderRows<T extends OrderableRow>(rows: readonly T[], order: CompareOrder): T[] {
  const byIndex = (a: T, b: T): number => a.index - b.index;
  const key = (row: T): number | null => (order === 'start' ? row.a?.start?.p50 : row.a?.duration?.p50) ?? null;
  const direction = order === 'start' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka === null || kb === null) return ka === kb ? byIndex(a, b) : ka === null ? 1 : -1;
    return direction * (ka - kb) || byIndex(a, b);
  });
}
