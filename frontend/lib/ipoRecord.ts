// What happened to past IPOs, in counts and words. Pure, with only type imports: tested in lib/ipoRecord.test.ts.
// The figures come from backend/stocksense/ipo_record.py, one entry a board.
import type { IpoAgainst, IpoBoardRecord, IpoSpread, Listing } from './api';

export type When = 'day' | '6m' | '1y' | '3y';
export type Buyer = 'allotted' | 'bought';
export const WHEN: { id: When; label: string; later: string }[] = [
  { id: 'day', label: 'First day', later: 'at the end of the first day' }, { id: '6m', label: '6 months', later: 'six months later' },
  { id: '1y', label: '1 year', later: 'a year later' }, { id: '3y', label: '3 years', later: 'three years later' },
];

export interface Outcome { spread: IpoSpread; against: IpoAgainst | null; stopped: number }

/** The counts for one choice; null when too few issues are old enough. The first day is only about the issue price. */
export function outcomeOf(b: IpoBoardRecord, when: When, buyer: Buyer): Outcome | null {
  if (when === 'day') return { spread: b.day_one, against: null, stopped: 0 };
  const a = b.after[when];
  return a ? { spread: a[buyer], against: a[buyer], stopped: a.stopped } : null;
}

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

export interface BandRow { label: string; n: number; loss: boolean }

/** Every issue in one of the bands, worst first, named from the edges in the file. */
export function bandRows(counts: number[], edges: number[]): BandRow[] {
  return counts.map((n, i) => {
    const lo = edges[i - 1], hi = edges[i];
    const label = lo === undefined ? `Lost more than ${pct(hi)}`
      : hi === undefined ? (lo === 1 ? 'More than doubled' : `Up more than ${pct(lo)}`)
      : hi <= 0 ? (hi === 0 ? `Lost up to ${pct(lo)}` : `Lost ${pct(hi)} to ${pct(lo)}`)
      : lo === 0 ? `Level, or up to ${pct(hi)} up` : `Up ${pct(lo)} to ${pct(hi)}`;
    return { label, n, loss: hi !== undefined && hi <= 0 };
  });
}

/** "28 in 100". Under one in a hundred is said as such, never as none. */
export function inHundred(n: number, of: number): string {
  const v = (100 * n) / of;
  return n === 0 ? 'none' : v < 1 ? 'fewer than 1 in 100' : `${Math.round(v)} in 100`;
}

/** What an amount became, to the nearest ₹100: the figures are history, not a quote. */
export const became = (amount: number, ret: number): number => Math.round((amount * (1 + ret)) / 100) * 100;

/** The result in one or two sentences, losers first. */
export function headline(b: IpoBoardRecord, when: When, buyer: Buyer, index: string): string | null {
  const o = outcomeOf(b, when, buyer);
  if (!o) return null;
  const later = WHEN.find(w => w.id === when)!.later;
  const { n, below } = o.spread;
  if (!o.against) {
    const big = b.day_one.bands.slice(-2).reduce((a, c) => a + c, 0); // from 40% up: the last two bands
    return `Of ${count(n)} IPOs, ${count(below)} ended the first day below the issue price. ${count(big)} ended it 40% or more above, which is ${inHundred(big, n)}.`;
  }
  return `Of ${count(n)} IPOs, ${count(below)} were worth less than you’d have paid ${later}, and ${count(o.against.behind)} had done worse than the ${index}.`;
}

export const count = (n: number): string => n.toLocaleString('en-IN');

/** The average is far above the middle when a few big winners carry it. */
export const skewed = (s: IpoSpread): boolean => s.mean - s.p50 > 0.08;

/** The latest price we know for a listing, from wherever, and what it means against the issue price. */
export function latest(l: Listing): { price: number; pct: number | null } | null {
  const price = l.price ?? l.close ?? null;
  return price === null ? null : { price, pct: l.issue_price ? (price / l.issue_price - 1) * 100 : null };
}

/** How many of the recent listings are under their issue price now, out of those with both figures. */
export function underWater(list: Listing[]): { known: number; below: number } {
  const known = list.map(l => latest(l)?.pct ?? null).filter((p): p is number => p !== null);
  return { known: known.length, below: known.filter(p => p < 0).length };
}
