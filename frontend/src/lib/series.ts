/**
 * Time-series helpers. Several API endpoints return rows newest-first (DESC);
 * charts and "latest" lookups must never depend on that order.
 */

function ts(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

/** Oldest → newest copy. Rows with unparseable times are dropped. */
export function chronological<T>(
  items: readonly T[] | null | undefined,
  time: (item: T) => string | null | undefined,
): T[] {
  if (!items?.length) return [];
  return items
    .map((item) => ({ item, t: ts(time(item)) }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t)
    .map((x) => x.item);
}

/** The newest row regardless of the order the API returned. */
export function latest<T>(
  items: readonly T[] | null | undefined,
  time: (item: T) => string | null | undefined,
): T | undefined {
  const sorted = chronological(items, time);
  return sorted.length ? sorted[sorted.length - 1] : undefined;
}
