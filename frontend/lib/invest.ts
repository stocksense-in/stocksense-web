// How an amount of money becomes a plan: the emergency fund first, then shares, bonds and gold by
// horizon and risk, each part spread over the kinds of fund that suit it, and part of the shares in
// direct stocks once the amount is large enough. The page passes in mix(), categories() and
// directShare() from lib/goals.ts, so this file has no value imports and `node --test` runs it as is.
// Pure, tested in lib/invest.test.ts.
import type { Category, Mix } from './goals';
import type { Pick } from './funds';
import type { Horizon } from './profile';

export type Mode = 'once' | 'monthly';
export type Asset = 'emergency' | 'equity' | 'stocks' | 'debt' | 'gold';

export interface Slice {
  asset: Asset;
  kind: string;      // a kind of fund from lib/goals.ts categories() (keys of FUND_QUERIES), or STOCKS
  amount: number;    // rupees, once or every month
  why: string;
  merged: string[];  // kinds too small to keep on their own, folded into this one
}

/** How the invested money splits, whatever the amount. */
export interface Split {
  mode: Mode;
  mix: Mix;                                                          // mix(years, risk)
  kinds: { equity: Category[]; debt: Category[]; gold: Category[] }; // categories(years, risk)
  stocksShare: number;                                               // directShare(...): part of the equity
}

export interface Input extends Split {
  amount: number;
  emergencyGap: number; // rupees the emergency fund still lacks
}

export interface Allocation {
  slices: Slice[];
  emergencyMonths: number | null; // monthly: months until the emergency fund is full
}

export const STOCKS = 'Direct stocks';
export const EMERGENCY_KIND = 'Liquid Fund';
export const EMERGENCY_MONTHS = 6;        // months of expenses to keep within a day's reach
export const MIN_SLICE: Record<Mode, number> = { once: 1_000, monthly: 500 }; // smaller parts fold into others
export const STEP = 100;                  // amounts are rounded to ₹100
export const MIN_POSITION = 10_000;       // as in lib/profile.ts: smaller stock buys lose too much to charges
/** Weights within the equity funds: the NIFTY 50 index fund is the core, small caps get half a share. */
export const WEIGHTS: Record<string, number> = { 'Index Fund (NIFTY 50)': 2, 'Small Cap Fund': 0.5 };

const ORDER: Asset[] = ['emergency', 'equity', 'stocks', 'debt', 'gold'];
const sum = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount, 0);
const largest = (xs: Slice[]) => xs.reduce((a, b) => (b.amount > a.amount ? b : a));
const minimum = (s: Slice, mode: Mode) =>
  s.asset === 'stocks' ? (mode === 'once' ? 2 * MIN_POSITION : MIN_SLICE.monthly) : MIN_SLICE[mode];

/** The parts of `invested` rupees before anything is folded or rounded. */
function parts(s: Split, invested: number): Slice[] {
  const out: Slice[] = [];
  const add = (asset: Asset, kind: string, value: number, why: string) => {
    if (value > 0) out.push({ asset, kind, amount: value, why, merged: [] });
  };
  const equity = invested * s.mix.equity;
  const stocks = s.kinds.equity.length ? equity * Math.min(1, Math.max(0, s.stocksShare || 0)) : 0;
  const weight = (c: Category) => WEIGHTS[c.name] ?? 1;
  const total = s.kinds.equity.reduce((a, c) => a + weight(c), 0);
  for (const c of s.kinds.equity) add('equity', c.name, ((equity - stocks) * weight(c)) / total, c.why);
  add('stocks', STOCKS, stocks, 'Part of the shares held directly, if you want to learn to pick companies: '
    + 'a few that pass your profile\'s checks, in equal amounts.');
  const [d0, d1] = s.kinds.debt;
  if (d0) add('debt', d0.name, invested * s.mix.debt, d1 ? `${d0.why} Alternative: ${d1.name}. ${d1.why}` : d0.why);
  const g0 = s.kinds.gold[0];
  if (g0) add('gold', g0.name, invested * s.mix.gold, g0.why);
  return out;
}

/** Split `amount` into the parts of a plan, each at least MIN_SLICE (or folded into a related part),
 *  rounded to ₹100, adding up to exactly `amount`. */
export function allocate(i: Input): Allocation {
  const amount = Math.max(0, Math.floor(Number.isFinite(i.amount) ? i.amount : 0));
  const gap = Math.max(0, Math.round(i.emergencyGap || 0));
  const out: Slice[] = [];
  let emergencyMonths: number | null = null;
  let invested = amount;
  if (gap > 0 && amount > 0) {
    // monthly: half, rounded up to ₹100
    const e = Math.min(amount, gap, i.mode === 'once' ? amount : Math.ceil(amount / 2 / STEP) * STEP);
    out.push({
      asset: 'emergency', kind: EMERGENCY_KIND, amount: e, merged: [],
      why: i.mode === 'once'
        ? 'The emergency fund comes first: money you can reach in a day, whatever markets are doing.'
        : 'Half of each month builds the emergency fund until it is full; after that, that half joins the rest of the plan.',
    });
    if (i.mode === 'monthly') emergencyMonths = Math.ceil(gap / e);
    invested -= e;
  }
  const slices = round(fold([...out, ...parts(i, invested)], i.mode), amount);
  slices.sort((a, b) => ORDER.indexOf(a.asset) - ORDER.indexOf(b.asset) || b.amount - a.amount);
  return { slices, emergencyMonths };
}

/** Fold parts below the minimum into the largest related part: equity funds and stocks into equity
 *  funds, the rest into the largest part that isn't the emergency fund (or into it, if nothing else is left). */
function fold(input: Slice[], mode: Mode): Slice[] {
  let out = input.map(s => ({ ...s, merged: [...s.merged] }));
  for (;;) {
    const small = out.filter(s => s.asset !== 'emergency' && s.amount < minimum(s, mode));
    if (!small.length || out.length < 2) return out;
    const s = small.reduce((a, b) => (b.amount < a.amount ? b : a));
    const others = out.filter(o => o !== s);
    const related = s.asset === 'equity' || s.asset === 'stocks'
      ? others.filter(o => o.asset === 'equity')
      : others.filter(o => o.asset === s.asset);
    const invested = others.filter(o => o.asset !== 'emergency');
    const into = largest(related.length ? related : invested.length ? invested : others);
    into.amount += s.amount;
    into.merged.push(s.kind, ...s.merged);
    out = out.filter(o => o !== s);
  }
}

/** Round each part down to ₹100 and give what's left to the largest invested part (the emergency
 *  fund keeps its exact amount), so the parts add up to `amount`. */
function round(input: Slice[], amount: number): Slice[] {
  if (!input.length) return [];
  const out = input.map(s => (s.asset === 'emergency' ? { ...s } : { ...s, amount: Math.floor(s.amount / STEP) * STEP }));
  const invested = out.filter(s => s.asset !== 'emergency');
  largest(invested.length ? invested : out).amount += amount - sum(out);
  return out.filter(s => s.amount > 0);
}

/** The invested amount from which every part of the split stands on its own (nothing folded),
 *  rounded up to ₹500. */
export function fullSplitFrom(s: Split): number {
  const need = parts(s, 1).map(p => minimum(p, s.mode) / p.amount);
  return need.length ? Math.ceil(Math.max(...need) / 500) * 500 : 0;
}

/** The share of equity, debt and gold the plan actually ends up with (the emergency fund counts as debt). */
export function effectiveMix(slices: Slice[]): Mix {
  const total = sum(slices);
  if (total <= 0) return { equity: 0, debt: 1, gold: 0 };
  const share = (assets: Asset[]) => sum(slices.filter(s => assets.includes(s.asset))) / total;
  const equity = share(['equity', 'stocks']);
  const gold = share(['gold']);
  return { equity, gold, debt: 1 - equity - gold };
}

/** A monthly amount for stocks is too small to buy well every month: set it aside and buy one stock
 *  every `every` months, at least MIN_POSITION each time. */
export function stockRhythm(monthly: number, minPosition = MIN_POSITION): { every: number; perBuy: number } {
  const every = monthly > 0 ? Math.max(1, Math.ceil(minPosition / monthly)) : 1;
  return { every, perBuy: monthly * every };
}

/** The first fund whose minimum investment the part meets; otherwise the first, flagged. */
export function choose(picks: Pick[], amount: number): { pick: Pick; belowMin: boolean } | null {
  if (!picks.length) return null;
  const ok = picks.find(p => p.fund.min_investment == null || p.fund.min_investment <= amount);
  return ok ? { pick: ok, belowMin: false } : { pick: picks[0], belowMin: true };
}

/** Years to plan for from the profile's horizon ("5+ years" plans for seven). */
export function yearsFor(h: Horizon): number {
  return h === '5y' ? 7 : h === '3y' ? 3 : 1;
}

/** The profile horizon that matches a number of years, for the stock screens. */
export function horizonFor(years: number): Horizon {
  return years >= 5 ? '5y' : years >= 3 ? '3y' : years >= 1 ? '1y' : '3m';
}
