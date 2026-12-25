// What holding a fund was like: every past stretch of the length someone has in mind, put in once or month by month,
// beside the average fund of its kind and NIFTY 50 index funds; one person's own SIP; and two or three funds over the
// same dates. All of it from weekly NAVs, so a day's low or high inside a week isn't seen. Describes the past, never what
// will come. Pure, with type imports only, so `npm test` runs it (lib/held.test.ts).
import type { AverageFund, NavPoint } from './mf';

export type How = 'once' | 'monthly';
/** What a fund is held beside: values in the same weeks as its NAVs, null before they start. */
export type Beside = Pick<AverageFund, 'values'> | null | undefined;

const DAY = 86_400_000, YEAR = 365.25;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;
/** Months since year 0, so that neighbouring months differ by one. */
const monthOf = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const later = (iso: string, years: number) => {
  const md = iso.slice(5) === '02-29' ? '02-28' : iso.slice(5);
  return `${Number(iso.slice(0, 4)) + years}-${md}`;
};

/** The index of the first NAV held in each month. */
function months(points: NavPoint[]): number[] {
  const out: number[] = [];
  points.forEach((p, i) => { if (!i || monthOf(p.date) !== monthOf(points[i - 1].date)) out.push(i); });
  return out;
}

/** The yearly rate, %, at which `parts` equal payments made at `days` (before the end) come to `worth` times what was put in. */
function rate(worth: number, days: number[]): number {
  const grown = (y: number) => days.reduce((s, d) => s + (1 + y) ** (d / YEAR), 0) / days.length;
  let lo = -0.999, hi = 20;
  for (let k = 0; k < 80; k++) {
    const y = (lo + hi) / 2;
    if (grown(y) < worth) lo = y; else hi = y;
  }
  return ((lo + hi) / 2) * 100;
}

// ── every past stretch of one length ─────────────────────────────────────────

export interface Stretch {
  start: string;
  end: string;
  worth: number;            // at the end, for each rupee put in
  yearly: number;           // % a year; for monthly payments, on each payment for the time it was in
  average: number | null;   // the same for the average fund of its kind, over the same dates
  nifty: number | null;     // and for NIFTY 50 index funds
  low: number;              // the lowest it stood on the way, % above or below the money put in by then
  lowDate: string;
  lowPaid: number;          // payments made by then
}

export interface Held {
  how: How;
  years: number;
  list: Stretch[];          // oldest start first
  worst: Stretch;
  middle: Stretch;
  best: Stretch;
  lost: number;             // how many ended below the money put in
  lowest: Stretch;          // the one that stood lowest on the way
  average: Ahead | null;
  nifty: Ahead | null;
  separate: number;         // how many stretches fit end to end in the history: the rest overlap
}
export interface Ahead { ahead: number; of: number }

export const LENGTHS = [1, 3, 5, 7];
const SLACK = 10;           // days a week-end may miss the exact date by
const LEVEL = 0.25;         // points a year that make two stretches as good as level
const SETTLED = 12;         // payments before a SIP's low counts: before that a few rupees swing it

/** The lengths a fund's history can speak to: at least a year of different starting dates. */
export const lengthsFor = (points: NavPoint[]): number[] =>
  points.length < 2 ? [] : LENGTHS.filter(y => (at(points[points.length - 1].date) - at(points[0].date)) / YEAR >= y + 1);

/** The length to open on: what money in this kind of fund is usually left for, or the longest its history allows. */
export function openingLength(points: NavPoint[], usual: number): number | null {
  const can = lengthsFor(points);
  return can.filter(y => y <= usual).pop() ?? can[0] ?? null;
}

const grew = (b: Beside, i: number, j: number): number | null => {
  const a = b?.values[i], z = b?.values[j];
  return a != null && z != null && a > 0 ? z / a : null;
};

function onceFrom(points: NavPoint[], i: number, j: number, average: Beside, nifty: Beside): Stretch {
  let k = i;
  for (let n = i; n <= j; n++) if (points[n].nav < points[k].nav) k = n;
  const days = [at(points[j].date) - at(points[i].date)];
  const yearly = (worth: number | null) => (worth === null ? null : (worth ** (YEAR / days[0]) - 1) * 100);
  const worth = points[j].nav / points[i].nav;
  return {
    start: points[i].date, end: points[j].date, worth, yearly: yearly(worth)!, average: yearly(grew(average, i, j)), nifty: yearly(grew(nifty, i, j)),
    low: (points[k].nav / points[i].nav - 1) * 100, lowDate: points[k].date, lowPaid: 1,
  };
}

/** A SIP's worth at the end for each rupee put in, when a payment is made at each of `pays`; null when a value is missing. */
function sipWorth(value: (i: number) => number | null | undefined, pays: number[], end: number): number | null {
  const last = value(end);
  if (last == null) return null;
  let units = 0;
  for (const i of pays) {
    const v = value(i);
    if (v == null || v <= 0) return null;
    units += 1 / v;
  }
  return (units * last) / pays.length;
}

function sipFrom(points: NavPoint[], pays: number[], end: number, average: Beside, nifty: Beside): Stretch {
  const days = pays.map(i => at(points[end].date) - at(points[i].date));
  const yearly = (b: Beside) => { const w = sipWorth(i => b?.values[i], pays, end); return w === null ? null : rate(w, days); };
  const worth = sipWorth(i => points[i].nav, pays, end)!;
  let units = 0, paid = 0, low = Infinity, lowAt = end, lowPaid = pays.length;
  for (let i = pays[0]; i <= end; i++) {
    if (i === pays[paid]) { units += 1 / points[i].nav; paid++; }
    if (paid < Math.min(SETTLED, pays.length)) continue;
    const now = (units * points[i].nav) / paid;
    if (now < low) { low = now; lowAt = i; lowPaid = paid; }
  }
  return {
    start: points[pays[0]].date, end: points[end].date, worth, yearly: rate(worth, days), average: yearly(average), nifty: yearly(nifty),
    low: (low - 1) * 100, lowDate: points[lowAt].date, lowPaid,
  };
}

/** Every stretch of `years` in the history: one starting each week, or for a SIP each month. Null when it is too short. */
export function held(points: NavPoint[], how: How, years: number, average?: Beside, nifty?: Beside): Held | null {
  if (!lengthsFor(points).includes(years)) return null;
  const list: Stretch[] = [];
  if (how === 'once') {
    let j = 0;
    for (let i = 0; i < points.length; i++) {
      const due = later(points[i].date, years);
      while (j < points.length && points[j].date < due) j++;
      if (j === points.length) break;
      if (at(points[j].date) - at(due) <= SLACK) list.push(onceFrom(points, i, j, average, nifty));
    }
  } else {
    const first = months(points), n = years * 12;
    for (let s = 0; s + n < first.length; s++) {
      if (monthOf(points[first[s + n]].date) - monthOf(points[first[s]].date) !== n) continue; // a month without a NAV
      list.push(sipFrom(points, first.slice(s, s + n), first[s + n], average, nifty));
    }
  }
  if (!list.length) return null;
  const ranked = [...list].sort((a, b) => a.yearly - b.yearly);
  const against = (key: 'average' | 'nifty'): Ahead | null => {
    const both = list.filter(s => s[key] !== null);
    return both.length ? { ahead: both.filter(s => s.yearly > s[key]!).length, of: both.length } : null;
  };
  return {
    how, years, list, worst: ranked[0], middle: middleOf(ranked), best: ranked[ranked.length - 1],
    lost: list.filter(s => s.worth < 1).length, lowest: list.reduce((a, b) => (b.low < a.low ? b : a)),
    average: against('average'), nifty: against('nifty'),
    separate: Math.max(1, Math.floor((at(points[points.length - 1].date) - at(points[0].date)) / YEAR / years + 0.05)),
  };
}

/** The middle of the ranked stretches, or one all but level with it that has something to stand beside. */
function middleOf(ranked: Stretch[]): Stretch {
  const mid = ranked[ranked.length >> 1];
  if (mid.average !== null) return mid;
  const near = ranked.filter(s => s.average !== null && Math.abs(s.yearly - mid.yearly) <= LEVEL).sort((a, b) => Math.abs(a.yearly - mid.yearly) - Math.abs(b.yearly - mid.yearly));
  return near[0] ?? mid;
}

/** "all 262", "none of the 262", "3 of the 262". */
export const outOf = (n: number, of: number): string => (n === 0 ? `none of the ${of}` : n === of ? `all ${of}` : `${n} of the ${of}`);

// ── your own SIP ─────────────────────────────────────────────────────────────

export interface Worth { worth: number; yearly: number | null }
export interface MySip { from: string; to: string; paid: number; put: number; fund: Worth; average: Worth | null; nifty: Worth | null }

/** The months a SIP can have started in: "2016-12", newest first, up to the month before the last NAV's. */
export function startMonths(points: NavPoint[]): string[] {
  const all = months(points).map(i => points[i].date.slice(0, 7));
  return all.slice(0, -1).reverse();
}

/** What `amount` a month since `start` ("2023-04") has become, in the fund and in what it is held beside. Buys at the first week-end
 *  price of each month. The yearly figure waits for a year of payments. Null when the start isn't in the history. */
export function mySip(points: NavPoint[], amount: number, start: string, average?: Beside, nifty?: Beside): MySip | null {
  const pays = months(points).filter(i => points[i].date.slice(0, 7) >= start), end = points.length - 1;
  if (!pays.length || points[pays[0]].date.slice(0, 7) !== start || !(amount > 0)) return null;
  const days = pays.map(i => at(points[end].date) - at(points[i].date)), put = amount * pays.length;
  const of = (w: number | null): Worth | null => (w === null ? null : { worth: w * put, yearly: pays.length > 12 ? rate(w, days) : null });
  return {
    from: points[pays[0]].date, to: points[end].date, paid: pays.length, put, fund: of(sipWorth(i => points[i].nav, pays, end))!,
    average: of(sipWorth(i => average?.values[i], pays, end)), nifty: of(sipWorth(i => nifty?.values[i], pays, end)),
  };
}

const NEAR = 0.5; // points a year that make no real difference

/** How a SIP is doing, in up to three sentences: the market first, then this fund, then how much the time is worth. `kind` names the
 *  similar funds, as in "Flexi Cap funds"; `needs` is the years a record of this kind of fund takes to say much. */
export function readSip(s: MySip, kind: string, needs: number): string[] {
  const out: string[] = [], a = s.average, down = s.fund.worth < s.put;
  if (down) {
    out.push(a && a.worth < s.put
      ? `It would be worth less than you put in, and so would the same SIP in the average of ${kind}. That points to the market more than to this fund.`
      : a ? `It would be worth less than you put in, while the same SIP in the average of ${kind} would be worth more. That is worth a closer look.`
      : 'It would be worth less than you put in.');
  }
  if (a && s.fund.yearly !== null && a.yearly !== null) {
    const gap = s.fund.yearly - a.yearly;
    out.push(Math.abs(gap) < NEAR ? `It has done about the same as the average of ${kind}.`
      : `It has been ${Math.abs(gap).toFixed(1)} points a year ${gap > 0 ? 'ahead of' : 'behind'} the average of ${kind}.`);
  }
  if (s.paid <= 12) out.push('Under a year of payments says almost nothing yet: most of the money has only just gone in.');
  else if (s.paid < needs * 12) out.push(`That is ${span(s.paid)} of payments. This kind of fund needs about ${needs} years before its record says much, either way.`);
  return out;
}

const span = (n: number) => {
  const y = Math.floor(n / 12), m = n % 12;
  return [y ? `${y} ${y === 1 ? 'year' : 'years'}` : '', m ? `${m} ${m === 1 ? 'month' : 'months'}` : ''].filter(Boolean).join(' and ');
};

// ── two or three funds over the same dates ───────────────────────────────────

export interface Side {
  worth: number;          // for each rupee, from the first shared date to the last
  yearly: number | null;  // % a year; null under a year
  fall: number;           // the worst fall inside these dates, %
  fallFrom: string;
  fallTo: string;
  swing: number | null;   // how far it swings in a year, %; needs a year of weeks
  low3: number | null;    // the worst and best 3 years inside these dates, % a year
  high3: number | null;
}
export interface Together { dates: string[]; values: number[][]; sides: Side[]; years: number; whole: boolean }

/** Funds over the dates they all have, for the last `years` of them (null for all). `whole` says the dates were as long as asked. */
export function together(funds: NavPoint[][], years: number | null): Together | null {
  if (funds.length < 2 || funds.some(f => !f.length)) return null;
  const maps = funds.map(f => new Map(f.map(p => [p.date, p.nav])));
  let dates = funds[0].map(p => p.date).filter(d => maps.every(m => m.has(d)));
  if (dates.length < 2) return null;
  let whole = true;
  if (years !== null) {
    const from = later(dates[dates.length - 1], -years), i = dates.findIndex(d => d > from);
    whole = i > 0;
    if (whole) dates = dates.slice(i - 1);
  }
  const values = maps.map(m => { const base = m.get(dates[0])!; return dates.map(d => m.get(d)! / base); });
  const long = (at(dates[dates.length - 1]) - at(dates[0])) / YEAR;
  return { dates, values, years: long, whole, sides: values.map(v => side(dates, v, long)) };
}

function side(dates: string[], v: number[], years: number): Side {
  let peak = 0, from = 0, to = 0, fall = 0;
  v.forEach((x, i) => {
    if (x > v[peak]) peak = i;
    if (x / v[peak] - 1 < fall) { fall = x / v[peak] - 1; from = peak; to = i; }
  });
  const steps = v.slice(1).map((x, i) => Math.log(x / v[i]));
  const three = held(dates.map((date, i) => ({ date, nav: v[i] })), 'once', 3);
  return {
    worth: v[v.length - 1], yearly: years >= 0.99 ? (v[v.length - 1] ** (1 / years) - 1) * 100 : null,
    fall: fall * 100, fallFrom: dates[from], fallTo: dates[to], swing: steps.length >= 50 ? sd(steps) * Math.sqrt(52) * 100 : null,
    low3: three?.worst.yearly ?? null, high3: three?.best.yearly ?? null,
  };
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const sd = (x: number[]) => { const m = mean(x); return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1)); };

const STEPS = 104; // two years of weeks before saying whether two funds move together

/** How closely two funds' weekly moves went together, from -1 to 1; null with under two years, or one that never moves. */
export function inStep(a: number[], b: number[]): number | null {
  const moves = (v: number[]) => v.slice(1).map((x, i) => Math.log(x / v[i]));
  const x = moves(a), y = moves(b);
  if (x.length < STEPS || x.length !== y.length) return null;
  const sx = sd(x), sy = sd(y), mx = mean(x), my = mean(y);
  if (!(sx > 1e-9) || !(sy > 1e-9)) return null;
  return x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (x.length - 1) / sx / sy;
}

/** What it means for someone thinking of holding both. */
export function stepWords(r: number): string {
  if (r >= 0.95) return 'moved almost in step, week by week. Holding both spreads your money very little.';
  if (r >= 0.8) return 'mostly moved together. Holding both spreads your money a little.';
  if (r >= 0.4) return 'moved together some of the time. Holding both spreads your money to some extent.';
  return 'moved mostly on their own. When one fell, the other often didn’t.';
}
