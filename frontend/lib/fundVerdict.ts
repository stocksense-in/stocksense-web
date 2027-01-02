// How a fund someone holds is judged, by the goal planner's own rule for its kind. lib/checkup.ts passes this on.
import type { Fund, FundQuery, Pick as FundPick } from './funds';
import { fellTooFar, maxFallOf, recordAge } from './funds.ts';
import { ordinal } from './inr.ts';
import type { FundQuote } from './worth';

/** The planner's rule a held fund is judged by: its own kind when the planner suggests it (`name`),
 *  otherwise the planner's rule for that style of fund applied to its category. Null when no
 *  like-for-like comparison exists (sector and theme funds, indices StockSense doesn't group). */
export interface FundKind { name: string | null; query: FundQuery }

export function fundKind(f: Pick<FundQuote, 'group' | 'category' | 'tracks'>, queries: Record<string, FundQuery>): FundKind | null {
  for (const [name, q] of Object.entries(queries)) {
    if (q.category === f.category && (q.tracks ?? null) === (f.tracks ?? null)) return { name, query: q };
  }
  if (f.category === 'Sectoral/Thematic') return null;
  const style: FundQuery['style'] | null = f.tracks ? 'passive' : f.group === 'Debt' ? 'debt'
    : f.group === 'Equity' || f.group === 'Hybrid' ? 'active' : null;
  if (!style) return null;
  const minAge = Object.values(queries).find(q => q.style === style)?.minAge ?? 3;
  return { name: null, query: { category: f.category, ...(f.tracks ? { tracks: f.tracks } : {}), style, minAge } };
}

export interface FundVerdict {
  passes: boolean;
  rank: number | null;  // among the category's funds that pass, best first
  of: number;
  listed: boolean;      // one of the funds the goal planner shows for its kind
  why: string;
  /** Why it doesn't pass: too short a record to judge, or behind similar funds too often. */
  miss?: 'new' | 'behind' | 'fell';
}

/** Whether a held fund passes, read from `ranked`: lib/funds.ts pickFunds() over its category's funds
 *  (the held one included) with no limit. `show` and `minPeriods` are that module's SHOW and MIN_PERIODS. */
export function fundVerdict(held: Fund, kind: FundKind, ranked: FundPick[], show: number, minPeriods: number): FundVerdict {
  const q = kind.query;
  const idx = ranked.findIndex(p => p.fund.code === held.code);
  const what = q.tracks ? `funds tracking ${q.tracks}` : `${q.category} funds`;
  if (idx >= 0) {
    const listed = kind.name != null && idx < show;
    const head = `Passes: ${ordinal(idx + 1)} of the ${ranked.length} ${what} that pass`;
    const tail = listed ? ', so the goal planner lists it.' : kind.name == null ? '. The goal planner doesn\'t suggest this kind of fund, so it lists none.' : '.';
    let detail: string;
    if (q.style === 'passive') {
      detail = ranked[idx].byCost ? costDetail(held, ranked) : returnDetail(held, ranked);
    } else {
      detail = ` ${ranked[idx].reason}.`;
    }
    return { passes: true, rank: idx + 1, of: ranked.length, listed, why: head + tail + detail };
  }
  const age = recordAge(held);
  let why: string, miss: FundVerdict['miss'] = 'new';
  if (age == null || age < q.minAge) {
    why = `${age == null ? 'Its age isn\'t known' : `${age.toFixed(1)} years old`}: the rule wants ${q.minAge}+ years of history, so the record covers good markets and bad.`;
  } else if (fellTooFar(held, q)) {
    miss = 'fell';
    why = `It once fell ${pct(Math.abs(held.max_drawdown!))}. A bond fund that falls more than ${maxFallOf(q)}% has usually lost money it lent, and the rule leaves it out.`;
  } else if (held.return_3y == null) {
    why = 'No 3-year return yet, so there is nothing to compare.';
  } else if (q.style !== 'passive' && ((held.rolling_3y_periods ?? 0) < minPeriods || held.rolling_3y_beat_pct == null)) {
    why = `Only ${held.rolling_3y_periods ?? 0} rolling 3-year periods to judge, under the ${minPeriods} the rule needs so one lucky stretch can't decide.`;
  } else if (q.style !== 'passive') {
    miss = 'behind';
    why = `Ahead of the typical ${q.category} fund in ${pct(held.rolling_3y_beat_pct)} of 3-year periods: the rule wants more than half.`;
  } else {
    why = 'It isn\'t among the funds the rule was run on.';
  }
  return { passes: false, rank: null, of: ranked.length, listed: false, miss, why: `Doesn't pass yet. ${why}` };
}

const MAINLY_COST = 'trackers of one index differ mainly in cost.';

/** Trackers ranked by 3-year return: the held one against the highest. */
function returnDetail(held: Fund, ranked: FundPick[]): string {
  const top = Math.max(...ranked.map(p => p.fund.return_3y ?? -Infinity));
  const mine = `${pct(held.return_3y, 2)} a year over 3 years`;
  return (held.return_3y ?? -Infinity) >= top
    ? ` Its ${mine} is the highest of them; ${MAINLY_COST}`
    : ` ${mine} against ${pct(top, 2)} for the highest: ${MAINLY_COST}`;
}

/** Trackers ranked by yearly cost, where the first is the cheapest and may not have the highest return. */
function costDetail(held: Fund, ranked: FundPick[]): string {
  const back = ` It returned ${pct(held.return_3y, 2)} a year over 3 years.`;
  if (held.expense_ratio == null) return ` Its yearly cost isn't known, so it comes after the ones with a known cost.${back}`;
  const low = Math.min(...ranked.map(p => p.fund.expense_ratio ?? Infinity));
  return held.expense_ratio <= low
    ? ` It costs ${pct(held.expense_ratio, 2)} a year, the lowest known cost among them; ${MAINLY_COST}${back}`
    : ` It costs ${pct(held.expense_ratio, 2)} a year against ${pct(low, 2)} for the lowest: ${MAINLY_COST}${back}`;
}

const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);
