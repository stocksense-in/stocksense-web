// The emergency fund's first mark: one month of expenses, on the way to six. It is a way of showing how far someone is, and
// changes nothing about how money is split (decision 85, with the other rules that were weighed in docs/ui/one-split.md).
// Pure, tested in lib/firstMark.test.ts; the rates come from lib/goals.ts through the caller.

/** Rates a year: how fast prices rise, and what the fund earns meanwhile. */
export interface Rates { prices: number; earns: number }

export const MARK_MONTHS = 1;
/** The yearly raise the pages show beside a fund that fills slowly: what a goal that doesn't fit is told to try too. */
export const RAISE = 0.1;
const FOREVER = 50 * 12;

/** Months of putting in `monthly` until the fund holds `target`, whose cost rises with prices meanwhile, as fundYears() in
 *  lib/goals.ts counts it: 0 when it is there already, null when it isn't within 50 years. With `raise`, the amount goes up by
 *  that part of itself after each year. */
export function monthsToFill(target: number, saved: number, monthly: number, r: Rates, raise = 0): number | null {
  const up = (1 + r.prices) ** (1 / 12), grows = (1 + r.earns) ** (1 / 12);
  let need = target, held = saved;
  for (let m = 0; m <= FOREVER; m++) {
    if (held >= need - 0.5) return m; // to the rupee
    held = (held + Math.max(0, monthly) * (1 + raise) ** Math.floor(m / 12)) * grows;
    need *= up;
  }
  return null;
}

export interface FirstMark {
  need: number;          // one month of expenses, in today's rupees
  held: number;          // months of expenses set aside now, one decimal, never rounded up
  reached: boolean;
  months: number | null; // until the first mark at this amount; 0 once it is reached
}

export function firstMark(expenses: number, saved: number, monthly: number, r: Rates): FirstMark {
  const need = Math.max(1, expenses) * MARK_MONTHS, have = Math.max(0, saved), months = monthsToFill(need, have, monthly, r);
  return { need, held: Math.floor((have / Math.max(1, expenses)) * 10 + 1e-6) / 10, reached: months === 0, months };
}

/** "9 months", "1 year 9 months", and past five years whole years, rounded up: a date that far off isn't known to the month. */
export function howLong(months: number): string {
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (months > 60) return say(Math.ceil(months / 12), 'year');
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? say(y, 'year') : '', m ? say(m, 'month') : ''].filter(Boolean).join(' ');
}
