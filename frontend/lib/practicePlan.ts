// A plan from /invest as practice orders: one line for every fund and share, with its charges, and a line
// for whatever stays in cash and why, so that the lines add up to the plan's amount to the paisa.
// Pure, with type imports only, so `node --test` runs lib/practicePlan.test.ts. The page passes in the
// rules it shares: apportion() and basket() from lib/invest.ts, charges() and fundStamp() from lib/paper.ts.
import type { Slice } from './invest';
import type { AnyOrder, FundOrder } from './paper';

/** What was found for one part of the plan: undefined while loading, 'failed' when it didn't load, 'none' when
 *  nothing passes the checks today. */
export type Found = undefined | 'failed' | 'none' | PlanFund | PlanShares;
export type PlanFund = Omit<FundOrder, 'amount'> & { min: number | null };
export interface PlanShares {
  companies: { symbol: string; name: string | null; sector: string | null; price: number | null; priceDay?: string; sharesDay?: string }[];
  /** How many companies the part is shared between, some of which may not have passed today. */
  holdings: number;
  /** Part of the list didn't load. */
  partial?: boolean;
  /** A monthly plan: the part is saved up, and buys one company this many months from now. */
  every?: number;
}

export type Kept = 'failed' | 'none' | 'saving' | 'whole-shares';
/** `passed` on what is left from the shares: fewer companies passed today than the part is shared between.
 *  `dear`: companies whose one share costs more than their equal part. */
export type PlanLine =
  | { is: 'fund'; kind: string; amount: number; charges: number; order: FundOrder; units: number; belowMin: number | null }
  | { is: 'shares'; kind: string; amount: number; charges: number; order: Extract<AnyOrder, { is: 'shares' }> }
  | { is: 'cash'; kind: string; amount: number; charges: 0; why: Kept; passed?: { n: number; of: number }; dear?: { names: string[]; each: number } };

export interface PlanReview {
  lines: PlanLine[];
  orders: AnyOrder[];
  loading: boolean;
  failed: boolean;   // something didn't load, so trying again may add to the orders
  total: number;     // what the lines add up to
  funds: number;     // in funds, after stamp duty
  shares: number;    // in shares, before charges
  charges: number;
  kept: number;      // of the total, what stays in cash
}

export interface Tools {
  apportion: (values: number[], total: number) => number[];
  basket: (buys: { price: number; shares: number }[], budget: number, fee: (value: number) => number) => { shares: number[] };
  fee: (value: number) => number;
  stamp: (amount: number) => number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
export const totalOf = (slices: { amount: number }[]): number => slices.reduce((a, s) => a + s.amount, 0);

/** The plan at a smaller size: each part keeps its share of the whole, in whole rupees. */
export function scaled(slices: Slice[], total: number, apportion: Tools['apportion']): Slice[] {
  const parts = apportion(slices.map(s => s.amount), Math.floor(total));
  return slices.map((s, i) => ({ ...s, amount: parts[i] }));
}

/** The most of a plan this cash can practise: all of it, or whole rupees of it, or 0 when a part would be
 *  smaller than the smallest order (`least`). */
export function fits(slices: Slice[], cash: number, least: number, apportion: Tools['apportion']): number {
  const whole = totalOf(slices);
  if (whole <= cash) return whole;
  const size = Math.max(0, Math.floor(cash));
  return size > 0 && scaled(slices, size, apportion).every(s => s.amount >= least) ? size : 0;
}

const isShares = (f: PlanFund | PlanShares): f is PlanShares => 'companies' in f;

/** Every part as an order or as cash. `found` is by the part's kind. */
export function reviewPlan(slices: Slice[], found: Record<string, Found>, tools: Tools): PlanReview {
  const lines: PlanLine[] = [];
  const cash = (kind: string, amount: number, why: Kept) => { if (amount > 0) lines.push({ is: 'cash', kind, amount, charges: 0, why }); };
  let loading = false, failed = false;
  for (const s of slices) {
    const f = found[s.kind];
    if (f === undefined) { loading = true; continue; }
    if (f === 'failed' || f === 'none') { failed ||= f === 'failed'; cash(s.kind, s.amount, f); continue; }
    if (!isShares(f)) {
      const { min, ...fund } = f;
      const charges = tools.stamp(s.amount);
      lines.push({ is: 'fund', kind: s.kind, amount: s.amount, charges, order: { ...fund, amount: s.amount }, units: r2(s.amount - charges) / f.nav, belowMin: min !== null && s.amount < min ? min : null });
      continue;
    }
    failed ||= !!f.partial;
    if (f.every && f.every > 1) { cash(s.kind, s.amount, 'saving'); continue; }
    if (!f.companies.length) { cash(s.kind, s.amount, f.partial ? 'failed' : 'none'); continue; }
    // A monthly plan buys one company at a time with the whole part; otherwise it is shared equally.
    const buys = (f.every ? f.companies.slice(0, 1) : f.companies).map(c => ({ ...c, price: c.price !== null && c.price > 0 ? c.price : null }));
    const each = s.amount / (f.every ? 1 : Math.max(f.holdings, buys.length));
    const { shares } = tools.basket(buys.map(b => ({ price: b.price ?? 0, shares: b.price ? Math.floor(each / b.price) : 0 })), s.amount, tools.fee);
    let left = s.amount;
    buys.forEach(({ price, ...c }, i) => {
      if (!price || !shares[i]) return;
      const charges = tools.fee(price * shares[i]);
      const amount = r2(price * shares[i] + charges);
      left = r2(left - amount);
      // No safety sale: a plan for years has to sit through falls.
      lines.push({ is: 'shares', kind: s.kind, amount, charges, order: { is: 'shares', ...c, qty: shares[i], price, stopPct: null } });
    });
    const dear = buys.filter((b, i) => b.price && !shares[i]).map(b => b.name ?? b.symbol);
    if (left > 0) lines.push({ is: 'cash', kind: s.kind, amount: left, charges: 0, why: 'whole-shares', ...(!f.every && buys.length < f.holdings && { passed: { n: buys.length, of: f.holdings } }), ...(dear.length && { dear: { names: dear, each: Math.floor(each) } }) });
  }
  const sum = (pick: (l: PlanLine) => number) => r2(lines.reduce((a, l) => a + pick(l), 0));
  return {
    lines, loading, failed,
    orders: lines.flatMap((l): AnyOrder[] => (l.is === 'cash' ? [] : l.is === 'fund' ? [{ is: 'fund', ...l.order }] : [l.order])),
    total: sum(l => l.amount),
    funds: sum(l => (l.is === 'fund' ? l.amount - l.charges : 0)),
    shares: sum(l => (l.is === 'shares' ? l.amount - l.charges : 0)),
    charges: sum(l => l.charges),
    kept: sum(l => (l.is === 'cash' ? l.amount : 0)),
  };
}
