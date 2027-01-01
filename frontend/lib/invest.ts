// How an amount of money becomes a plan: the emergency fund first, then shares, bonds and gold by
// horizon and risk, in as few funds as do the job, and part of the shares in direct stocks once the
// amount is large enough. splitMoney() is the one rule every page of the new look uses, for an amount
// and for a goal alike (decision 68); allocate() is the older rule, kept for the classic look only.
// The page passes in the rules from lib/goals.ts, so this file has no value imports and `node --test`
// runs it as is. Pure, tested in lib/invest.test.ts and, over the whole grid, lib/split.test.ts.
import type { Category, GoalKind, Mix, Risk } from './goals';
import type { Pick } from './funds';
import type { Horizon } from './profile';

export type Mode = 'once' | 'monthly';
/** `both` is one fund that holds shares and bonds together, for amounts too small for two funds. */
export type Asset = 'emergency' | 'equity' | 'both' | 'stocks' | 'debt' | 'gold';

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
/** The smallest part in shares that stands on its own. ₹500 a month is what we take any fund to accept; our data has the least
 *  for a one-time purchase only, and there several NIFTY 50 index funds that pass the checks take ₹100 (decision 79; one-time
 *  amounts since decision 85). */
export const SMALL_PART: Record<Mode, number> = { once: 100, monthly: 100 };
export const MIN_POSITION = 10_000;       // as in lib/profile.ts: smaller stock buys lose too much to charges
/** Weights within the equity funds: the NIFTY 50 index fund is the core, small caps get half a share. */
export const WEIGHTS: Record<string, number> = { 'Index Fund (NIFTY 50)': 2, 'Small Cap Fund': 0.5 };

const ORDER: Asset[] = ['emergency', 'equity', 'both', 'stocks', 'debt', 'gold'];
const sum = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount, 0);
const largest = (xs: Slice[]) => xs.reduce((a, b) => (b.amount > a.amount ? b : a));
const minimum = (s: Slice, mode: Mode) =>
  s.asset === 'stocks' ? (mode === 'once' ? 2 * MIN_POSITION : MIN_SLICE.monthly) : MIN_SLICE[mode];

// ── the one rule ────────────────────────────────────────────────────────────

/** A second or third share fund joins once it would hold this much: four of them make the ₹1 lakh (₹10,000 a month)
 *  in shares from which directShare() adds companies. */
export const EXTRA_FUND: Record<Mode, number> = { once: 25_000, monthly: 2_500 };
export const BOTH_KIND = 'Aggressive Hybrid Fund';
/** What that one fund counts as in shares: SEBI's rules keep it at 65-80%, and the check-up counts 70% too. */
export const BOTH_SHARES = 0.7;

export interface Money {
  amount: number; mode: Mode; years: number; risk: Risk;
  kind?: GoalKind;       // of the goal it is for, if any
  emergencyGap?: number; // rupees the emergency fund still lacks; only an amount without a goal asks about it
}

/** A goal's money to split: what goes in each month, or, when nothing more is needed, what is there already. */
export const goalMoney = (g: { years: number; saved: number; kind: GoalKind }, sip: number, risk: Risk): Money =>
  ({ amount: sip > 0 ? sip : g.saved, mode: sip > 0 ? 'monthly' : 'once', years: g.years, risk, kind: g.kind });

/** SPLIT_RULES in lib/goals.ts: how much goes where, before the size of the amount matters. */
export interface SplitRules {
  startYears: (years: number, risk: Risk, kind?: GoalKind) => number;
  mix: (years: number, risk: Risk, kind?: GoalKind) => Mix;
  categories: (years: number, risk: Risk, kind?: GoalKind) => { equity: Category[]; debt: Category[]; gold: Category[] };
  directShare: (years: number, risk: Risk, now: number, monthly: number) => number;
}

export interface Divided extends Allocation {
  target: Mix; // what the rule for those years aims for, whatever the amount
}

/** The same plan for someone who’d rather not pick companies: that part goes to the index fund, and nothing else moves. */
export function withoutCompanies(slices: Slice[]): Slice[] {
  const part = sum(slices.filter(s => s.asset === 'stocks')), core = slices.find(s => s.asset === 'equity');
  return part > 0 && core ? slices.filter(s => s.asset !== 'stocks').map(s => (s === core ? { ...s, amount: s.amount + part } : s)) : slices;
}

const down = (v: number) => Math.floor((v + 1e-6) / STEP) * STEP;

/** Splits money the same way whichever page asks. The shares part is never above the rule for those years: it is rounded
 *  down, and what is too small to stand (SMALL_PART) goes to bonds, never into shares. An amount too small for two funds of
 *  the usual least goes into one that holds both where the rule allows that much in shares; where it doesn't, or where no fund
 *  that holds both takes so little at once, the index fund gets the small part the rule does allow, and bonds the rest. The
 *  parts add up to the whole. */
export function splitMoney(m: Money, r: SplitRules): Divided {
  const amount = Math.max(0, Math.floor(Number.isFinite(m.amount) ? m.amount : 0)), least = MIN_SLICE[m.mode], small = SMALL_PART[m.mode];
  const from = r.startYears(m.years, m.risk, m.kind), target = r.mix(from, m.risk, m.kind), kinds = r.categories(from, m.risk, m.kind);
  const slices: Slice[] = [];
  const add = (asset: Asset, kind: string, value: number, why: string, merged: string[] = []) => { if (value > 0) slices.push({ asset, kind, amount: value, why, merged }); };

  // The emergency fund first: all of a sum, half of a monthly amount, until it is full.
  const gap = Math.max(0, Math.round(m.emergencyGap || 0));
  let emergency = 0;
  if (gap > 0 && amount > 0) {
    emergency = Math.min(amount, Math.max(gap, least), m.mode === 'once' ? amount : Math.ceil(amount / 2 / STEP) * STEP);
    // What is left has to be enough to invest: from twice the least on, the emergency fund leaves that much, so ₹1,050 invests no less than ₹1,000.
    if (amount - emergency < least) emergency = m.mode === 'monthly' && amount >= 2 * least ? amount - least : amount;
    add('emergency', EMERGENCY_KIND, emergency, m.mode === 'once'
      ? 'The emergency fund comes first: money you can reach in a day, whatever markets are doing.'
      : `${emergency === amount ? 'All' : 'Half'} of each month builds the emergency fund until it is full; after that, it joins the rest of the plan.`);
  }

  const invested = amount - emergency, both = target.equity >= BOTH_SHARES && (m.mode === 'monthly' || invested >= least);
  const wanted = Math.min(target.equity * invested, invested - (both ? least : small)), metals = kinds.gold[0];
  if (both && wanted < BOTH_SHARES * invested - 1e-6) {
    add('both', BOTH_KIND, invested, 'One fund that holds shares and bonds together: 65% to 80% in shares under SEBI’s rules, and we count 70%. It does the job of two funds while the amount is small.');
  } else {
    const equity = down(wanted) >= small ? down(wanted) : 0;
    const gold = down(target.gold * invested) >= least ? down(target.gold * invested) : 0;
    const stocks = down(equity * r.directShare(from, m.risk, m.mode === 'once' ? equity : 0, m.mode === 'monthly' ? equity : 0));
    const inFunds = equity - stocks, weight = (c: Category) => WEIGHTS[c.name] ?? 1, all = kinds.equity.reduce((a, c) => a + weight(c), 0);
    const [core, ...rest] = kinds.equity.map(c => ({ c, value: down((inFunds * weight(c)) / all) }));
    const own = rest.filter(x => x.value >= EXTRA_FUND[m.mode]);
    if (core) add('equity', core.c.name, inFunds - own.reduce((a, x) => a + x.value, 0), core.c.why, rest.filter(x => !own.includes(x)).map(x => x.c.name));
    for (const x of own) add('equity', x.c.name, x.value, x.c.why);
    add('stocks', STOCKS, stocks, 'Part of the shares held directly, if you want to learn to pick companies: '
      + 'a few that pass your profile\'s checks, in equal amounts.');
    // Under the usual least, the kind of bond fund that has some taking so little: no corporate bond fund that passes does.
    const inBonds = invested - equity - gold, [bonds, other] = target.equity > 0 && inBonds < least ? [...kinds.debt].reverse() : kinds.debt;
    if (bonds) add('debt', bonds.name, inBonds, other ? `${bonds.why} Alternative: ${other.name}. ${other.why}` : bonds.why, target.gold > 0 && !gold && metals ? [metals.name] : []);
    if (metals) add('gold', metals.name, gold, metals.why);
  }
  slices.sort((a, b) => ORDER.indexOf(a.asset) - ORDER.indexOf(b.asset) || b.amount - a.amount);
  return { slices, target, emergencyMonths: m.mode === 'monthly' && emergency > 0 ? Math.ceil(gap / emergency) : null };
}

/** The amount from which the shares part comes within five points of what the rule aims for, rounded up to ₹500: rounding to
 *  ₹100 alone can take more off a smaller one, and where the aim is high, bonds keep the least a fund asks for. */
export function sharesFrom(target: Mix, mode: Mode): number {
  if (target.equity > 0 && target.equity < BOTH_SHARES) return STEP / 0.05;
  return target.equity > 0 ? Math.ceil(MIN_SLICE[mode] / Math.min(target.equity, 1 - target.equity) / 500 - 1e-9) * 500 : 0;
}

/** Why a plan holds five points or more less in shares than its years and risk aim for; null when it doesn't. `one`: a single
 *  fund that holds both. `none`: the part would be too small to stand. `bonds`: they keep the least a fund asks for. `whole`:
 *  parts are whole hundreds, and shares are rounded down. */
export function aimGap(target: Mix, slices: Slice[], mode: Mode): 'one' | 'none' | 'bonds' | 'whole' | null {
  const invested = slices.filter(s => s.asset !== 'emergency'), held = effectiveMix(invested).equity;
  if (target.equity - held < 0.05 - 1e-9) return null;
  if (invested.some(s => s.asset === 'both')) return 'one';
  if (held === 0) return 'none';
  return down(target.equity * sum(invested)) > sum(invested) - MIN_SLICE[mode] && sum(invested) >= MIN_SLICE[mode] && target.equity >= BOTH_SHARES ? 'bonds' : 'whole';
}

/** How a goal's money was shown split before that rule (goals saved then have no `split`): straight by the mix, with
 *  parts too small for a fund left standing. */
export function splitBefore(amount: number, target: Mix): Mix {
  const [equity, debt, gold] = apportion([target.equity, target.debt, target.gold], amount, STEP);
  return { equity, debt, gold };
}

/** Whether the newer split is worth telling someone about whose goal still has the older one: a part of theirs is too
 *  small for a fund of its own, or at least one rupee in twenty would move. */
export function worthChanging(amount: number, mode: Mode, target: Mix, slices: Slice[]): boolean {
  const was = splitBefore(amount, target), is = effectiveMix(slices);
  if (!(amount > 0)) return false;
  const small = slices.length > 0 && Object.values(was).filter(v => v > 0).length > 1 && Object.values(was).some(v => v > 0 && v < MIN_SLICE[mode]);
  const moved = (Math.abs(was.equity / amount - is.equity) + Math.abs(was.debt / amount - is.debt) + Math.abs(was.gold / amount - is.gold)) / 2;
  return small || moved >= 0.05 - 1e-9;
}

// ── the older rule, for the classic look ────────────────────────────────────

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
  const equity = share(['equity', 'stocks']) + BOTH_SHARES * share(['both']);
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

/** Shares `total` out in steps, in proportion to `values`, so the parts add up to exactly `total`
 *  (the largest leftovers get the spare steps): whole percentages that make 100, SIPs in ₹100s. */
export function apportion(values: number[], total: number, step = 1): number[] {
  const all = values.reduce((a, v) => a + v, 0);
  if (!(all > 0) || !(total > 0)) return values.map(() => 0);
  const exact = values.map(v => (v / all) * total / step);
  const out = exact.map(v => Math.floor(v + 1e-9));
  let spare = Math.floor(total / step) - out.reduce((a, v) => a + v, 0);
  const byLeftover = exact.map((v, i) => ({ i, left: v - out[i] })).sort((a, b) => b.left - a.left);
  for (const { i } of byLeftover) if (spare-- > 0) out[i]++;
  const parts = out.map(v => v * step);
  const odd = total - parts.reduce((a, v) => a + v, 0); // total isn't a whole number of steps
  if (odd > 0) parts[values.indexOf(Math.max(...values))] += odd;
  return parts;
}

/** An estimate to three figures: a growth projection isn't known to the rupee. */
export function roughly(v: number): number {
  if (!(v > 0)) return 0;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2);
  return Math.round(v / step) * step;
}

/** The whole plan in one sentence: what comes first, then what is invested and in what. */
export function planSentence(p: { mode: Mode; slices: Slice[]; owes?: boolean }, money: (v: number) => string): string {
  const per = p.mode === 'monthly' ? ' a month' : '';
  const of = (...assets: Asset[]) => sum(p.slices.filter(s => assets.includes(s.asset)));
  const first = of('emergency');
  const invested = sum(p.slices) - first;
  const parts = ([['shares', of('equity', 'stocks')], ['one fund that holds shares and bonds', of('both')], ['bonds', of('debt')], ['gold', of('gold')]] as const).filter(([, v]) => v > 0);
  const listed = parts.map(([name, v]) => `${money(v)} in ${name}`);
  const say = invested <= 0 ? 'All of this goes to your emergency fund for now. That’s the right first step.'
    : first > 0 ? `Put ${money(first)}${per} aside for emergencies first, and invest ${money(invested)}${per}.`
    : parts.length === 1 ? `Invest all ${money(invested)}${per} in ${parts[0][0]}.`
    : `Invest ${money(invested)}${per}: ${listed.slice(0, -1).join(', ')} and ${listed[listed.length - 1]}.`;
  return p.owes ? `Pay off your card or loan first. After that, ${say[0].toLowerCase()}${say.slice(1)}` : say;
}

/** Whole shares that fit in `budget` with their charges, and what is left over. Starts from the shares
 *  given and gives up one at a time, cheapest first, when charges would push the total over. */
export function basket(buys: { price: number; shares: number }[], budget: number, fee: (value: number) => number): { shares: number[]; cost: number; fees: number; left: number } {
  const shares = buys.map(b => Math.max(0, Math.floor(b.shares)));
  for (;;) {
    const values = buys.map((b, i) => b.price * shares[i]);
    const cost = values.reduce((a, v) => a + v, 0);
    const fees = values.reduce((a, v) => a + (v > 0 ? fee(v) : 0), 0);
    const held = buys.map((b, i) => ({ i, price: b.price })).filter(x => shares[x.i] > 0);
    if (cost + fees <= budget || !held.length) return { shares, cost, fees, left: budget - cost - fees };
    shares[held.reduce((a, b) => (b.price < a.price ? b : a)).i]--;
  }
}
