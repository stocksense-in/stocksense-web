// Putting a goal's mix right, over the years: with new money first, since selling can cost tax and an exit load; moving
// out of shares in parts as a step of the plan nears; and what selling, or taking the money out, could cost.
// Pure, tested in lib/goalMix.test.ts. The mix and its steps come from lib/goals.ts through glide() (lib/goalTrack.ts),
// the tax rates from lib/rules.ts; both come in as arguments. Prices are taken to stand still while it is done.

/** Fewer points than this between what is held and the plan is ordinary movement. */
export const DRIFT = 0.05;
/** New money gets this many months to put the mix right before moving anything is worth a thought; a step of the plan is
 *  prepared for as long before it. */
export const YEAR = 12;
/** Parts to move when the plan has none of this in shares any more, a month apart, and at most this many before a step. */
const LATE_PARTS = 3, STEP_PARTS = 4;
/** What many share funds take from units sold within a year of buying them. */
export const EXIT_LOAD = 0.01;
/** Less than this isn't worth an order of its own. */
const LEAST = 1000;

export interface Money { value: number; shares: number; sip: number } // now, and what goes in a month

export interface Right {
  over: boolean;         // more in shares than planned, or less
  off: number;           // rupees between what is in shares and what the plan has there
  months: number | null; // of new money, all of it to the short side, until the mix is right; null when a year isn't enough
  rest: number;          // rupees that would still have to move after that year
}

/** How new money alone puts the mix right, or null when it is close enough. `equity` is the plan's part in shares. */
export function putRight({ value, shares, sip }: Money, equity: number): Right | null {
  if (value <= 0 || Math.abs(shares / value - equity) < DRIFT) return null;
  const off = shares - equity * value, over = off > 0;
  // All the new money goes to the other side, so each month closes the gap by the short side's planned part of it.
  const each = sip * (over ? equity : 1 - equity);
  const need = each > 0 ? Math.ceil(Math.abs(off) / each - 1e-9) : Infinity;
  return { over, off: Math.abs(off), months: need <= YEAR ? need : null, rest: Math.max(0, Math.abs(off) - each * YEAR) };
}

export interface MoveOut {
  late: boolean;                             // the plan has none of this in shares any more
  newMoney: number;                          // months of new money that go to bonds first
  total: number;                             // what is left to move out of shares
  parts: { after: number; amount: number }[]; // months from now
}

/** Moving to a lower part in shares, `to`, in equal parts. `months` is the time until the plan's step, or, below 0, since it.
 *  Before a step, new money goes to bonds first and only the rest is moved. Null when there is nothing to move, or the step
 *  is more than a year off. */
export function moveOut({ value, shares, sip }: Money, to: number, months: number, untilDate: number): MoveOut | null {
  if (months > YEAR || value <= 0) return null;
  const late = months < 1, newMoney = late ? 0 : Math.floor(months);
  const total = Math.max(0, shares - to * (value + newMoney * sip));
  if (shares - to * value < LEAST) return null;
  if (total < LEAST) return { late, newMoney, total: 0, parts: [] };
  // Each part is done before the step, or within three months after it, and well before the money is needed. Counting from
  // the step, someone who has moved one part and comes back is told of the two that are left, not of three new ones.
  const count = late ? Math.max(1, Math.min(LATE_PARTS + Math.ceil(Math.min(0, months)), Math.floor(untilDate))) : Math.max(1, Math.min(STEP_PARTS, Math.ceil(newMoney / 3)));
  const gap = late ? 1 : Math.max(1, Math.floor(newMoney / count));
  const each = Math.round(total / count / 100) * 100;
  return { late, newMoney, total, parts: Array.from({ length: count }, (_, i) => ({ after: i * gap, amount: i === count - 1 ? Math.round(total - each * (count - 1)) : each })) };
}

/** What of lib/rules.ts is used, for listed shares and share funds. */
export interface TaxRules { short: number; long: number; exempt: number; cess: number; months: { equity: number } }
export interface SaleCost { gain: number; tax: number; young: number; load: number }

/** The most that selling `amount` of the shares part could cost, from the goal's own figures: as if all of the goal's gain
 *  sat in what is sold. Oldest units go first, so only what is left after older ones are used up is young.
 *  `years` is how many tax years the parts fall in: each has its own tax-free amount. Not counted: other gains that year. */
export function saleCost(amount: number, m: Money & { put: number }, equity: number, years: number, r: TaxRules): SaleCost {
  const gain = Math.min(amount, Math.max(0, m.value - m.put));
  const newerThan = (months: number) => Math.min(amount, Math.max(0, amount - Math.max(0, m.shares - months * m.sip * equity)));
  const young = newerThan(YEAR), quick = Math.min(gain, newerThan(r.months.equity)), slow = Math.max(0, gain - quick - r.exempt * years);
  return { gain, tax: (quick * r.short + slow * r.long) * (1 + r.cess), young, load: young * EXIT_LOAD };
}

/** The most tax on taking out everything from bond funds at the end, at the top slab rate: their gains count as income. */
export const bondTax = (finish: number, paidIn: number, slab: number, cess: number): number => Math.max(0, finish - paidIn) * slab * (1 + cess);
