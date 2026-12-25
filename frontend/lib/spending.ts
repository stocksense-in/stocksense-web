// Spending a sum over the years: what a retirement goal could pay a month, and for how long. Each month's money is a goal
// of its own, as far away as that month, so the planner's own mix, planning rates and bad case say what to set aside for it.
// Nothing is left at the end. Pure, tested in lib/spending.test.ts; the planner's rules come in as an argument.
import type { Mix, Planner, Risk } from './goals';

/** Years to show. The first is about as long as many people need; nobody knows their own number. */
export const LASTS = [20, 25, 30, 35];

export interface Spending {
  pay: number;     // a month from ₹1, in the money of the day it starts; it rises with prices
  mix: Mix;        // of the whole, on that day
  soon: number;    // the part meant for the first three years
}

/** `risk` null keeps all of it in bonds, as the plan leaves it on its date; `bad` is the bad case for every month's money. */
export function spending(years: number, risk: Risk | null, bad: boolean, p: Planner): Spending {
  const months = Math.round(years * 12), at = (left: number): Mix => (risk === null ? { equity: 0, debt: 1, gold: 0 } : p.mix(left, risk));
  const parts = Array.from({ length: months }, (_, k) => (1 + p.inflation) ** (k / 12) / p.growthPath(k, at, bad ? { off: p.off } : undefined)[k]);
  const total = parts.reduce((a, v) => a + v, 0), mix = { equity: 0, debt: 0, gold: 0 };
  let soon = 0;
  parts.forEach((v, k) => {
    const m = at(k / 12);
    for (const a of ['equity', 'debt', 'gold'] as const) mix[a] += (m[a] * v) / total;
    if (k < 36) soon += v / total;
  });
  return { pay: 1 / total, mix, soon };
}

/** Rupees a month out of `sum`, to three figures: nothing decades away is known better than that. */
export function payFrom(sum: number, s: Spending): number {
  const v = sum * s.pay, step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 2);
  return Math.round(v / step) * step;
}
