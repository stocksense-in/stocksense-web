// Which real funds to show under each kind of fund the goal planner suggests. Transparent rules,
// shown on the page. Managed share funds: enough history, not behind most similar funds, then the longest
// record and the smallest swings first. Being ahead in the past didn't say who came out ahead next, and
// swings did carry over (decision 94, docs/suggestions-audit-2027-01.md). Debt funds of one kind hold much
// the same, so how often they were ahead partly shows their cost: it orders them. Index trackers go by the
// lowest cost when it is known, else the best 3-year return among trackers of the same index (which
// mostly reflects lower costs). No costs are known yet: a source has to be cleared first. Each pick
// also says what would take it off the list: the figure where the next fund in line would pass it.
// Pure, tested in lib/funds.test.ts. Data: /mf/funds (AMFI NAVs, direct plans, growth option).

export interface Fund {
  code: number;
  name: string;
  amc: string;
  category: string;
  tracks: string | null;
  age_years: number | null;
  min_investment: number | null;
  return_1y: number | null;
  return_3y: number | null;
  return_5y: number | null;
  rolling_3y_beat_pct: number | null;
  rolling_3y_periods: number | null;
  volatility: number | null;
  max_drawdown: number | null;
  expense_ratio?: number | null;       // direct plan, % a year; missing or null when not known
  expense_ratio_date?: string | null;  // the day it is for
  regular?: RegularPlan | null;        // its regular plan (lib/regular.ts); null when none was matched for certain
  history_from?: string;               // the first value we hold, which can be years after the fund opened
  nav_date?: string;
  one_off?: OneOff | null;
  kin?: string | null;                 // in a category that mixes too much, the narrower kind it is compared within
}

/** A bond or mixed fund's jump that won't come again, mostly money back from a loan that had failed: the week of the largest in
 *  the last five years, what it gave, how many there were, and the returns without them (null for a period that has none). */
export interface OneOff { date: string; pct: number; count: number; return_1y: number | null; return_3y: number | null; return_5y: number | null }

const YEAR_MS = 365.25 * 86_400_000;
/** The years of a fund's life we can judge it on: its age, or the values we hold when those start later. */
export function recordAge(f: { age_years: number | null; history_from?: string; nav_date?: string }): number | null {
  if (f.age_years == null || !f.history_from || !f.nav_date) return f.age_years;
  return Math.min(f.age_years, Math.round((Date.parse(f.nav_date) - Date.parse(f.history_from)) / YEAR_MS * 10) / 10);
}

/** The same fund's regular plan: its own code and unit value, and how many points a year less it earned. */
export interface RegularPlan {
  code: number; isin: string | null; nav: number; nav_date: string;
  gap_1y: number | null; gap_3y: number | null; gap_5y: number | null;
}

export type Style = 'passive' | 'active' | 'debt';

/** `maxFall`: a bond fund that ever fell further than this, in %, doesn't pass. Interest rates move one by a few per cent; more
 *  than that was a borrower failing, and money needed in a year or two has no time to wait for it to come back. */
export interface FundQuery { category: string; tracks?: string; style: Style; minAge: number; maxFall?: number }

export const MAX_DEBT_FALL = 5;
export const maxFallOf = (q: FundQuery): number | null => q.maxFall ?? (q.style === 'debt' ? MAX_DEBT_FALL : null);
export const fellTooFar = (f: Fund, q: FundQuery): boolean => { const most = maxFallOf(q); return most !== null && f.max_drawdown != null && f.max_drawdown < -most; };

/** The planner's kinds of fund (lib/goals.ts categories()) as API queries. `wrong`: what can go wrong with a fund of this kind, said
 *  beside every one of them. The falls are those of the funds in our data since December 2016. */
export const FUND_QUERIES: Record<string, FundQuery & { wrong: string }> = {
  'Index Fund (NIFTY 50)': { category: 'Index Fund (Equity)', tracks: 'NIFTY 50', style: 'passive', minAge: 3, wrong: 'It falls as far as the market does: by more than a third in early 2020. It can take years to come back.' },
  'Flexi Cap Fund': { category: 'Flexi Cap', style: 'active', minAge: 5, wrong: 'It can fall as far as the market, about a third at the typical fund’s worst, and the manager can choose badly for years.' },
  'Mid Cap Fund': { category: 'Mid Cap', style: 'active', minAge: 5, wrong: 'It can fall further than the index fund: by up to 44% for one of these funds.' },
  'Small Cap Fund': { category: 'Small Cap', style: 'active', minAge: 5, wrong: 'It can fall much further than the index fund: by more than half for one of these funds.' },
  'Aggressive Hybrid Fund': { category: 'Aggressive Hybrid', style: 'active', minAge: 5, wrong: 'Most of it is in shares, so it can still lose a quarter, as the typical one did at its worst.' },
  'Balanced Advantage Fund': { category: 'Balanced Advantage', style: 'active', minAge: 5, wrong: 'How much is in shares is the manager’s call, and it still falls when markets do: by nearly a fifth at the typical fund’s worst.' },
  'Liquid Fund': { category: 'Liquid', style: 'debt', minAge: 3, maxFall: 1, wrong: 'Very little, but its value isn’t promised: a borrower it lent to can fail.' },
  'Short Duration Fund': { category: 'Short Term', style: 'debt', minAge: 3, wrong: 'It can dip for some months when interest rates rise, and a borrower can fail to pay: one of these funds once lost a fifth.' },
  'Arbitrage Fund': { category: 'Arbitrage', style: 'debt', minAge: 3, maxFall: 2, wrong: 'It can earn less than a savings account for some months.' },
  'Corporate Bond Fund': { category: 'Corporate Bond', style: 'debt', minAge: 3, wrong: 'It can lose a little when interest rates rise, and a company can fail to pay.' },
  'Banking and PSU Fund': { category: 'Banking and PSU', style: 'debt', minAge: 3, wrong: 'It can lose a little when interest rates rise.' },
  'Gold ETF / Gold Fund': { category: 'FoF Domestic', tracks: 'Gold', style: 'passive', minAge: 3, wrong: 'Gold earns nothing by itself, and its price fell by almost a quarter in 2026.' },
};

export const MIN_PERIODS = 52; // a year of weekly 3-year windows, so one lucky stretch can't top the list
export const MIN_BEAT = 50;    // managed and debt funds must beat the category median more often than not
export const SHOW = 3;
// Trackers are ranked by cost only when it is known for at least this share of them; with fewer, a
// dear fund would lead just because its cost is the one we have.
export const COST_COVERAGE = 0.8;

type Metric = 'rolling_3y_beat_pct' | 'volatility' | 'return_3y' | 'return_5y' | 'expense_ratio';

/** Something that would take a pick off the list: the fund's figure now and the line it would cross. */
export interface Removal {
  metric: Metric;
  now: number;
  threshold: number;
  rule: string; // in words, e.g. 'its 3-year return falls below 8.31% a year (now 8.32%)'
}

/** `next` is the fund next in line, the first one that passes the checks but isn't shown. `byCost` is
 *  set when trackers were ranked by cost: pass it to rule() and nextInLine() so the page says so. */
export interface Pick { fund: Fund; reason: string; removal: Removal[]; next: Fund | null; byCost?: true }

// The order each style lists funds in, best first; `missing` sorts a fund without the figure last.
interface Key { metric: Metric | 'age_years' | 'record'; higher: boolean; missing: number }
const KEYS: Record<Style, Key[]> = {
  passive: [{ metric: 'return_3y', higher: true, missing: -99 }, { metric: 'age_years', higher: true, missing: 0 }],
  active: [{ metric: 'record', higher: true, missing: 0 }, { metric: 'volatility', higher: false, missing: 99 }],
  debt: [{ metric: 'rolling_3y_beat_pct', higher: true, missing: 0 }, { metric: 'volatility', higher: false, missing: 99 },
    { metric: 'return_3y', higher: true, missing: -99 }],
};

const COST_KEYS: Key[] = [{ metric: 'expense_ratio', higher: false, missing: 99 }, ...KEYS.passive];
const keysFor = (q: FundQuery, byCost?: boolean) => (byCost && q.style === 'passive' ? COST_KEYS : KEYS[q.style]);

/** Whole years of values we hold for a fund: its weekly 3-year periods, and the three years before the first could end. */
export const recordYears = (f: Fund): number => Math.floor((f.rolling_3y_periods ?? 0) / 52 + 3);

const figure = (f: Fund, k: Key) => (k.metric === 'record' ? recordYears(f) : f[k.metric]) ?? null;

const order = (keys: Key[]) => (a: Fund, b: Fund) => {
  for (const k of keys) {
    const d = (figure(b, k) ?? k.missing) - (figure(a, k) ?? k.missing);
    if (d) return k.higher ? d : -d;
  }
  return 0;
};

const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);
const num = (v: number) => String(Number(v.toFixed(2))); // 98.9, 100, 8.31: as precise as the data, no padding
const exact = (v: number | null) => (v == null ? '—' : `${num(v)}%`);

function clause(metric: Metric, now: number, threshold: number, q: FundQuery): Removal {
  const n = num(now), t = num(threshold);
  const rule = metric === 'rolling_3y_beat_pct'
    ? `it beats the typical ${q.category} fund in ${threshold === MIN_BEAT ? 'half or fewer' : `under ${t}%`} of its 3-year periods (now ${n}%)`
    : metric === 'expense_ratio' ? `its cost rises above ${t}% a year (now ${n}%)`
    : metric === 'volatility' ? `its swings grow past ${t}% a year (now ${n}%)`
    : `its ${metric === 'return_3y' ? 3 : 5}-year return falls below ${t}% a year (now ${n}%)`;
  return { metric, now, threshold, rule };
}

/** What would take `f` off the list. The next fund in line overtakes it if `f` falls behind on the first
 *  figure where they differ, or slips at all on one where they are level (each assumes the rest hold).
 *  With nobody in line, only the screen's own line can: half of the periods for managed and debt funds. */
export function removal(f: Fund, next: Fund | null, q: FundQuery, byCost = false): Removal[] {
  const half = q.style === 'passive' || f.rolling_3y_beat_pct == null ? [] : [clause('rolling_3y_beat_pct', f.rolling_3y_beat_pct, MIN_BEAT, q)];
  if (!next) return half;
  const out: Removal[] = q.style === 'active' ? half : []; // its order never reaches that line, so it is said as well
  for (const k of keysFor(q, byCost)) {
    if (k.metric === 'record') { if (recordYears(f) !== recordYears(next)) break; continue; } // both grow by a year a year
    if (k.metric === 'age_years') break; // both grow older at the same pace, so age never changes places
    const a = f[k.metric], b = next[k.metric];
    if (a == null || b == null) {
      if (a == null && b == null) continue; // level: neither has the figure
      break;                                // the next fund has no figure here, so it can't pass on this one
    }
    out.push(clause(k.metric, a, b, q));
    if (a !== b) break;
  }
  return out;
}

/** The fund's smallest first purchase, when that is more than `amount`. Null when it fits, or isn't known. */
export const overMinimum = (f: { min_investment: number | null }, amount: number): number | null =>
  (f.min_investment !== null && f.min_investment > amount ? f.min_investment : null);

/** Up to `SHOW` funds that pass the checks for this kind of fund, each with why it is listed and what
 *  would remove it. With an `amount`, only among the funds that take one that small. */
export function pickFunds(funds: Fund[], q: FundQuery, show = SHOW, amount?: number): Pick[] {
  const near = amount === undefined ? funds : funds.filter(f => overMinimum(f, amount) === null);
  const among = near.length < funds.length ? ' that take this amount' : '';
  const old = near.filter(f => (recordAge(f) ?? 0) >= q.minAge && f.return_3y != null && !fellTooFar(f, q));
  const passing = q.style === 'passive' ? old : old.filter(f => f.rolling_3y_beat_pct != null
    && f.rolling_3y_beat_pct > MIN_BEAT && (f.rolling_3y_periods ?? 0) >= MIN_PERIODS);
  const costed = passing.filter(f => f.expense_ratio != null).length;
  const byCost = q.style === 'passive' && costed > 0 && costed >= COST_COVERAGE * passing.length;
  const ranked = [...passing].sort(order(keysFor(q, byCost)));
  const next = ranked[show] ?? null;
  const why = (f: Fund) => byCost
    ? (f.expense_ratio == null
      ? `Cost not known, so listed after the funds tracking ${q.tracks} with a known cost`
      : `Costs ${pct(f.expense_ratio, 2)} a year, among the lowest of ${costed} funds tracking ${q.tracks}${among} with a known cost`)
      + `; ${pct(f.return_3y)} a year over 3 years`
    : q.style === 'passive'
    ? `${pct(f.return_3y)} a year over 3 years, among the highest of ${old.length} funds tracking ${q.tracks}${among}; trackers differ mainly in cost`
    : q.style === 'active'
    ? `${recordYears(f)} years in our data and swings of ${pct(f.volatility, 0)} a year: among the longest records and smallest swings of the ${passing.length} ${q.category} funds that pass${among}. Its worst fall was ${pct(f.max_drawdown == null ? null : -f.max_drawdown, 0)}`
    : `Ahead of the typical ${q.category} fund in ${pct(f.rolling_3y_beat_pct, 0)} of 3-year periods; ${pct(f.return_3y)} a year over 3 years, swings ${pct(f.volatility)} a year${f.max_drawdown == null || f.max_drawdown > -0.1 ? '' : `. Its worst fall was ${pct(-f.max_drawdown)}`}`;
  return ranked.slice(0, show).map(f => ({ fund: f, reason: why(f), removal: removal(f, next, q, byCost), next, ...(byCost && { byCost }) }));
}

/** The picks for a part of a plan: funds whose minimum it meets, and how many more pass but ask for more (`dearer`).
 *  When no fund that passes takes so little, those that ask for the least: the page then says how much that is. */
export function picksFor(funds: Fund[], q: FundQuery, amount = 0): { picks: Pick[]; dearer: number } {
  if (!(amount > 0)) return { picks: pickFunds(funds, q), dearer: 0 };
  const over = pickFunds(funds, q, funds.length).flatMap(p => overMinimum(p.fund, amount) ?? []);
  let picks = pickFunds(funds, q, SHOW, amount), dearer = over.length;
  if (!picks.length && over.length) {
    picks = pickFunds(funds, q, SHOW, Math.min(...over));
    dearer -= picks.length;
  }
  return { picks, dearer };
}

/** What would remove a pick, as one sentence for the page. */
export function dropOut(p: Pick, q: FundQuery): string {
  const most = maxFallOf(q);
  return dropBecause(p, q) + (most === null ? '' : ` A fall of more than ${most}% would take it off too.`);
}

function dropBecause(p: Pick, q: FundQuery): string {
  const { fund: f, next } = p;
  if (!p.removal.length) {
    return p.byCost && next ? 'Nothing in line would replace it on cost: the next fund in line has no known cost to compare.'
      : 'Nothing in line would replace it: no other fund of this kind passes the checks yet.';
  }
  if (next && keysFor(q, p.byCost).every(k => figure(f, k) === figure(next, k))) {
    return 'Would drop out on any slip: the next fund in line is level with it on every figure the list is sorted by.';
  }
  return `Would drop out if ${p.removal.map(r => r.rule).join('; or if ')}.`;
}

/** The first fund that passes but isn't shown, with the figure that ranks it. */
export function nextInLine(next: Fund, q: FundQuery, byCost = false): string {
  if (byCost && q.style === 'passive') {
    return `Next in line: ${next.name}, ` + (next.expense_ratio == null
      ? `cost not known, ${exact(next.return_3y)} a year over 3 years.` : `costs ${exact(next.expense_ratio)} a year.`);
  }
  return `Next in line: ${next.name}, `
    + (q.style === 'passive' ? `${exact(next.return_3y)} a year over 3 years.` : q.style === 'active' ? `${recordYears(next)} years in our data, swings ${exact(next.volatility)} a year.` : `ahead of the typical fund in ${exact(next.rolling_3y_beat_pct)} of 3-year periods.`);
}

/** The rule in words, for the page. */
export function rule(q: FundQuery, byCost = false): string {
  if (byCost && q.style === 'passive') {
    return `Funds tracking ${q.tracks} for ${q.minAge}+ years, lowest yearly cost first, then the highest 3-year return: `
      + 'they hold the same things, so the difference is mostly cost.';
  }
  return q.style === 'passive'
    ? `Funds tracking ${q.tracks} for ${q.minAge}+ years, highest 3-year return first: they hold the same things, so the difference is mostly cost.`
    : q.style === 'active'
    ? `Funds with ${q.minAge}+ years of history that were ahead of the category's typical fund in more than half of rolling 3-year periods, longest record first, then the smallest swings. We don’t put the highest returns first: in our data, share funds that had been ahead most often did no better afterwards than the rest, as a rule. How much a fund swings did carry over, a little. Smaller swings don’t mean higher returns.`
    : `Funds with ${q.minAge}+ years of history that were ahead of the category's typical fund in more than half of rolling 3-year periods, most often ahead first, then the steadiest, then the highest 3-year return. Funds that once fell more than ${maxFallOf(q)}% are left out: that is a borrower failing, not interest rates. Bond funds of one kind hold much the same, so this is partly about cost.`
}
