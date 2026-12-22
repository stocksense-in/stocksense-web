// "Regular or direct?": the regular plan of a fund against its direct plan. Both hold the same things; the regular
// one also pays a commission to whoever sold it, every year, out of the fund. What that has cost is measured by the
// backend from both plans' unit values on the same dates (backend/stocksense/mf_regular.py), and arrives as
// `regular` on each fund. Pure, with type imports only, so `npm test` runs it (lib/regular.test.ts).
import type { FundQuote, HoldingsState, Row, Split } from './checkup';
import type { Fund, RegularPlan } from './funds';

export type PlanKind = 'direct' | 'regular';

/** Under this many points a year the two plans cost about the same; a few funds charge nothing extra. */
export const SAME = 0.05;

/** The yearly gap over the longest period both plans have, or null when the fund is too new to measure. */
export function measured(r: RegularPlan | null | undefined): { gap: number; years: 1 | 3 | 5 } | null {
  if (!r) return null;
  if (r.gap_5y != null) return { gap: r.gap_5y, years: 5 };
  if (r.gap_3y != null) return { gap: r.gap_3y, years: 3 };
  return r.gap_1y != null ? { gap: r.gap_1y, years: 1 } : null;
}

export const gapPct = (gap: number): string => `${gap.toFixed(2)}%`;

/** What the regular plan has cost, in a sentence; null when there is no regular plan to speak of. */
export function gapSentence(r: RegularPlan | null | undefined): string | null {
  if (!r) return null;
  const m = measured(r);
  if (!m) return 'This fund is too new to say what its regular plan costs. That needs a year of both plans’ unit values.';
  const over = m.years === 1 ? 'over the last year' : `over ${m.years} years`;
  return m.gap < SAME ? `The regular plan of this fund earned about the same ${over}, so it cost almost nothing extra.`
    : `The regular plan of this fund earned ${gapPct(m.gap)} ${m.years === 1 ? '' : 'a year '}less ${over}.`;
}

/** Rupees the regular plan takes from `value` in a year, beyond what the direct plan does. */
export const yearCost = (value: number, gap: number): number => (value * gap) / 100;

export interface Outcome { put: number; direct: number; regular: number; less: number }

/** What a sum now and an amount each month (paid at the start of the month, as the goal planner counts it) come to in
 *  each plan, if the direct plan earns `rate` a year (0.11 is 11%) and the regular one `gap` points less. */
export function outcomes({ lump = 0, monthly = 0, years, rate, gap }: { lump?: number; monthly?: number; years: number; rate: number; gap: number }): Outcome {
  const months = Math.round(years * 12);
  const ends = (yearly: number) => {
    const m = (1 + yearly) ** (1 / 12);
    let v = lump;
    for (let k = 0; k < months; k++) v = (v + monthly) * m;
    return v;
  };
  const direct = ends(rate), regular = ends(rate - gap / 100);
  return { put: lump + monthly * months, direct, regular, less: direct - regular };
}

/** The goal planner's yearly rate for what a fund holds, so that every estimate on the site uses the same one. */
export const planningRate = (s: Split, rates: { equity: number; debt: number; gold: number }): number =>
  s.equity * rates.equity + s.debt * rates.debt + s.gold * rates.gold;

// ── finding the plan someone holds ──────────────────────────────────────────

/** Search words without the plan, which the fund's name here doesn't carry: "HDFC Flexi Cap Fund - Regular Plan -
 *  Growth", as a statement prints it, is `HDFC Flexi Cap Fund` and `regular`. */
export function planWords(text: string): { words: string; plan: PlanKind | null } {
  const regular = /\b(regular|reg)\b/i.test(text), direct = /\b(direct|dir)\b/i.test(text);
  const said = regular || direct || /\bplan\b|\s[-–]\s/i.test(text);
  const words = text.replace(/\b(regular|reg|direct|dir|plan|option)\b/gi, ' ').replace(/[()]|\s[-–]+(?=\s|$)|^[-–]+\s/g, ' ').replace(/\s+/g, ' ').trim();
  return { words: said ? words.replace(/\s*[-–]*\s*\bgrowth$/i, '').replace(/\s*[-–]+$/, '').trim() : words, plan: regular === direct ? null : regular ? 'regular' : 'direct' };
}

export interface PlanChoice<F extends Fund = Fund> { fund: F; plan: PlanKind }

/** Each fund as the plans someone could hold: both when its regular plan is known, or only the one asked for. */
export function planChoices<F extends Fund>(funds: F[], only: PlanKind | null = null): PlanChoice<F>[] {
  return funds.flatMap(fund => (['direct', 'regular'] as const)
    .filter(plan => (!only || plan === only) && (plan === 'direct' || !!fund.regular)).map(plan => ({ fund, plan })));
}

// ── what someone's regular plans cost ───────────────────────────────────────

export interface Commission { id: number; label: string; cost: number }

/** Rupees a year each regular plan held costs at its own fund's gap, largest first. One without a value, or too new to
 *  measure, or with next to no gap, isn't counted. */
export function commissions(s: HoldingsState, rows: Row[], funds: Record<number, FundQuote | null | undefined>): Commission[] {
  return s.holdings.flatMap(h => {
    if (h.kind !== 'fund' || h.plan !== 'regular') return [];
    const row = rows.find(r => r.id === h.id), m = measured(funds[h.code]?.regular);
    return row?.value && m && m.gap >= SAME ? [{ id: h.id, label: row.label, cost: yearCost(row.value, m.gap) }] : [];
  }).sort((a, b) => b.cost - a.cost);
}
