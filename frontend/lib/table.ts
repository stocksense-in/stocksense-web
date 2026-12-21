// Sorting for the new interface's tables. Pure, tested in lib/table.test.ts.

export type Dir = 'asc' | 'desc';
export type SortValue = string | number | null | undefined;

const missing = (v: SortValue) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

/** A sorted copy. Rows without a value go last in either direction; ties keep their order. */
export function sortRows<T>(rows: readonly T[], value: (row: T) => SortValue, dir: Dir): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a), y = value(b);
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign;
    return String(x).localeCompare(String(y), 'en-IN', { numeric: true }) * sign;
  });
}

/** Next state when a header is pressed: numbers start from the largest, words from A. */
export function nextSort(current: { key: string; dir: Dir } | null, key: string, numeric: boolean): { key: string; dir: Dir } {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: numeric ? 'desc' : 'asc' };
}
