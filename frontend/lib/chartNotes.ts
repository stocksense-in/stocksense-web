/** What a chart needs beside it to be read honestly: dividends that look like falls, and periods with no bar. */

export interface PaidOnChart { t: number; ex_date: string; per_share: number; pct: number }

const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const rupees = (v: number) => `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const moved = (pct: number) => (Math.abs(pct) < 0.05 ? 'unchanged' : `${pct < 0 ? 'down' : 'up'} ${Math.abs(pct).toFixed(1)}%`);

/** The marks on the line, one per day with a large dividend. */
export function dividendMarks(points: { t: number }[], paid: PaidOnChart[]): { at: number; label: string }[] {
  return paid.flatMap(d => { const at = points.findIndex(p => p.t === d.t); return at < 0 ? [] : [{ at, label: `${rupees(d.per_share)} dividend, ${day(d.ex_date)}` }]; });
}

/** `words` is the period, as in "past year"; `change` the price's move in %, `counted` the same with the dividends added. */
export function dividendNote(paid: PaidOnChart[], words: string, change: number | null, counted: number | null): string | null {
  if (!paid.length) return null;
  const big = paid.reduce((a, b) => (b.pct > a.pct ? b : a));
  const what = paid.length === 1
    ? `The mark is a dividend of ${rupees(big.per_share)} a share on ${day(big.ex_date)}, ${big.pct}% of the price the evening before.`
    : `The ${paid.length} marks are large dividends. The largest was ${rupees(big.per_share)} a share on ${day(big.ex_date)}, ${big.pct}% of the price the evening before.`;
  const why = 'A share usually opens lower by about the dividend that day: the money has gone to the shareholders, so that part of the drop is not a loss.';
  const total = change === null || counted === null ? '' : ` Over the ${words} the price is ${moved(change)}; with ${paid.length === 1 ? 'this dividend' : 'these dividends'} added, ${moved(counted)}.`;
  return `${what} ${why}${total}`;
}

/** The chart can't reach as far back as asked: `from` is the first day whose price can be compared with today's. */
export const sinceDay = (from: string) => `since ${day(from)}`;
export const startNote = (from: string) =>
  `The chart starts on ${day(from)}. That day the price moved further than NSE lets a share move in a day, and we found no filing or price record that explains it, so earlier prices may not compare with today’s.`;

/** The fiscal years or quarters from first to last, with null where there is no figure, so a missing one leaves a gap. */
export function withGaps<T>(rows: T[], key: (r: T) => number, step = 1): { key: number; row: T | null }[] {
  if (!rows.length) return [];
  const by = new Map(rows.map(r => [key(r), r]));
  const first = key(rows[0]), last = key(rows[rows.length - 1]);
  return Array.from({ length: Math.round((last - first) / step) + 1 }, (_, i) => first + i * step).map(k => ({ key: k, row: by.get(k) ?? null }));
}

/** Quarters counted from year 0, and back to the quarter's last day. */
export const quarterNo = (iso: string) => Number(iso.slice(0, 4)) * 4 + Math.floor((Number(iso.slice(5, 7)) - 1) / 3);
export const quarterEnd = (no: number) => `${Math.floor(no / 4)}-${['03-31', '06-30', '09-30', '12-31'][no % 4]}`;
