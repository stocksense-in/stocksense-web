// The plan for all of somebody's money, and how new money brings it nearer. Apart from lib/whole.ts, which every page with a total loads.
// Pure, tested in lib/whole.test.ts.
import type { Mix, Risk } from './goals';
import { planOf, type MixFor, type Parts, type Place, type Whole } from './whole.ts';

/** What the whole would hold in rupees by everyone's plan: each goal's money by the time that goal has, and the rest by `rest`. Cash counts as bonds. */
export function planned(places: Place[], total: number, rest: Mix, risk: Risk, day: string, mix: MixFor): Omit<Parts, 'cash'> {
  const out = { equity: 0, debt: 0, gold: 0 };
  const add = (v: number, m: Mix) => { out.equity += v * m.equity; out.debt += v * m.debt; out.gold += v * m.gold; };
  let left = total;
  for (const p of places) { const v = Math.min(p.value, left); add(v, planOf(p.goal, risk, day, mix)); left -= v; }
  add(left, rest);
  return out;
}

/** Months of new money that are looked at together. After a year it is time to look again. */
export const MONTHS_AHEAD = 12;

export interface Fit {
  mix: Mix;          // for the new money
  before: number;    // what they have, without the cash this money comes from
  has: number;       // of that, in shares
  after: number;     // with the new money: once, or a year of it
  plan: number;      // of that, in shares by their plan
  says: 'over' | 'some' | 'under' | 'close'; // more in shares than planned and none goes there; less goes there than usual; they have less than planned; the usual split
  companies: boolean; // they have as much in single companies as the plan has for them, or more
}

/** How new money brings the whole nearer to the plan, and nothing has to be sold. It goes where something is missing, and never more of it into
 *  shares than its own years allow: what they own may be steady, but this money still has a date. Null when it can't make a difference:
 *  they own nothing, or it is needed too soon for shares. `amount` is what is left after the emergency fund. */
export function fitNew(o: { whole: Whole; amount: number; once: boolean; /** Of this money itself, by its years. */ own: Mix; /** Of what is in no goal. */ rest: Mix; directShare: number; risk: Risk; day: string; mix: MixFor }): Fit | null {
  const { whole: w, own } = o;
  if (!(o.amount > 0) || own.equity === 0) return null;
  // What they have to invest is this money, and so is the cash they listed as waiting to be invested.
  const fromRest = o.once ? Math.min(o.amount, w.invest.away) : 0, fromCash = o.once ? Math.min(o.amount - fromRest, w.cash) : 0;
  const before = Math.max(0, w.total - fromRest - fromCash), fresh = o.once ? o.amount : o.amount * MONTHS_AHEAD;
  if (before < 1) return null;
  const plan = planned(w.places, before, o.rest, o.risk, o.day, o.mix);
  const has = { equity: w.parts.equity, gold: w.parts.gold, debt: Math.max(0, before - w.parts.equity - w.parts.gold) };
  const want = { equity: plan.equity + own.equity * fresh, debt: plan.debt + own.debt * fresh, gold: plan.gold + own.gold * fresh };
  const lacks = { equity: Math.max(0, want.equity - has.equity), debt: Math.max(0, want.debt - has.debt), gold: Math.max(0, want.gold - has.gold) };
  const all = lacks.equity + lacks.debt + lacks.gold;
  const equity = all > 0 ? Math.min(own.equity, lacks.equity / all) : own.equity, steady = lacks.debt + lacks.gold;
  // Shares at their limit leave more than bonds and gold lack only when they have plenty of both, and then it waits in bonds.
  const gold = steady > 0 ? Math.min((1 - equity) * (lacks.gold / steady), lacks.gold / fresh) : 0;
  const mix = { equity, gold, debt: 1 - equity - gold };
  const off = has.equity / before - plan.equity / before;
  return {
    mix, before, has: has.equity, after: before + fresh, plan: want.equity,
    says: equity * o.amount < 100 ? 'over' : equity < own.equity - 0.02 ? 'some' : off < -0.05 ? 'under' : 'close',
    companies: w.companies > 0 && w.companies >= o.directShare * want.equity,
  };
}
