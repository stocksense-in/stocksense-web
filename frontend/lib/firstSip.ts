// "Your first SIP, rehearsed": the numbers, dates and states behind /first-sip, from the KYC to selling. Pure, tested in
// lib/firstSip.test.ts. Every rule here has a row in docs/course-sources.md, with its source; when one changes, change both.
// What a direct or regular plan comes to is lib/regular.ts, tax is lib/tax.ts, the planning rates are lib/goals.ts.

export const LEAST = 100, MOST = 1_000_000;
/** Stamp duty on units bought, SIPs included: 0.005% of what goes in. */
export const STAMP = 0.00005;
/** Failed monthly payments in a row after which the fund house has to cancel the SIP. */
export const FAILS = 3;
/** An example, and said to be one: we don't hold each fund's exit load. */
export const EXAMPLE_LOAD = { pct: 1, months: 12 };
/** One-year SIPs in the NIFTY 50, dividends where known, by starting month: ml/reports/bad-case-2026-12.md. One in ten did
 *  worse than `low`; `gold` is the same for gold. */
export const YEAR_ONE = { count: 219, since: 'October 2007', low: -0.109, gold: -0.081, worst: -0.655 };
/** The middle gap of large cap funds, as the course gives it: only for the made-up fund, when no real one loads. */
export const MADE_UP = { name: 'Example Large Cap Fund', category: 'Large Cap', gap: 1.2, nav: 50 };

// ── what someone chooses ────────────────────────────────────────────────────

export const STAGES = ['kyc', 'where', 'plan', 'pay', 'first', 'later', 'done'] as const;
export type Stage = typeof STAGES[number];

const ANSWERS = {
  kyc: ['new', 'validated', 'registered', 'hold', 'unsure'],
  place: ['house', 'central', 'broker', 'app', 'seller'],
  pick: ['plain', 'idcw', 'regular', 'direct'],
  mode: ['sip', 'once'],
  limit: ['exact', 'double', 'lakh'],
  when: ['morning', 'late', 'weekend'],
  bounce: ['ready', 'leave'],
  fall: ['carry', 'pause', 'stop', 'sell'],
  sell: ['early', 'two', 'end'],
} as const;
type Answers = typeof ANSWERS;
export type Kyc = Answers['kyc'][number];
export type Place = Answers['place'][number];
export type PlanPick = Answers['pick'][number];
export type Mode = Answers['mode'][number];
export type Limit = Answers['limit'][number];
export type When = Answers['when'][number];
export type Fall = Answers['fall'][number];
export type Sell = Answers['sell'][number];
export type Chosen = { [K in keyof Answers]?: Answers[K][number] };

/** The fund rehearsed with. `gap` is the points a year its regular plan earned less; `from` says whose gap it is. */
export interface SipFund {
  code: number | null; name: string; category: string;
  nav: number; navDate: string | null; regularNav: number | null;
  gap: number; gapYears: number; from: 'fund' | 'similar' | 'example';
  rate: number;    // the planning rate for what it holds
  shares: number;  // the part of it in shares, 0 to 1
}

export interface Run extends Chosen {
  purpose: string; goal: number | null; // the goal it is for, by its id in this browser
  fund: SipFund; amount: number; years: number;
  stage: Stage;
  day: number; payday: number; // 1 to 28; payday 0 is the last day of the month
  raise: number;               // % more each year: 0, 5 or 10
}

export interface Saved { v: 1; now: Run | null; /** Whether one was ever taken to the end. */ been: boolean; checks: string[] }
export const emptySaved = (): Saved => ({ v: 1, now: null, been: false, checks: [] });

export const CHECKS: { id: string; title: string; how: string }[] = [
  { id: 'cushion', title: 'I have money put by for a bad month', how: 'Without it, the first emergency is paid for by selling the fund, perhaps in a fall.' },
  { id: 'kyc', title: 'My KYC says Validated', how: 'Look it up with your PAN on the site of any KYC registration agency (KRA). If it says On hold or Rejected, nothing goes through until it’s fixed.' },
  { id: 'bank', title: 'The money comes from a bank account in my own name', how: 'Fund houses refuse money from anyone else’s account, a parent’s or a partner’s included.' },
  { id: 'nominee', title: 'I’ve named a nominee', how: 'You must name one or sign that you don’t want one. Naming one makes it far easier for your family to claim the money.' },
  { id: 'direct', title: 'The name on the last screen says Direct and Growth', how: 'Read it on the confirmation, not the search page. If neither “Direct” nor “Regular” is there, stop and find out.' },
  { id: 'load', title: 'I know what leaving early costs', how: 'Look for “exit load” in the scheme information document or the factsheet, on the fund house’s site.' },
  { id: 'date', title: 'The SIP date is just after my payday', how: 'And the mandate’s upper limit leaves room for the raises I plan.' },
  { id: 'fall', title: 'I’ve decided what I’ll do when it falls', how: 'Decide now, while it’s easy. A fall in the first year is ordinary.' },
];

// ── reading what was saved ──────────────────────────────────────────────────

const words = (v: unknown, most: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : null);
const between = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const whole = (v: unknown, lo: number, hi: number): v is number => between(v, lo, hi) && Number.isInteger(v);

function fundOf(v: unknown): SipFund | null {
  const f = v as Partial<Record<keyof SipFund, unknown>> | null;
  if (!f || typeof f !== 'object') return null;
  const name = words(f.name, 200), category = words(f.category, 80);
  if (!name || !category || !between(f.nav, 0.0001, 1e7) || !between(f.gap, 0, 5) || !between(f.gapYears, 0, 5) || !between(f.rate, 0, 0.3) || !between(f.shares, 0, 1)) return null;
  if (f.from !== 'fund' && f.from !== 'similar' && f.from !== 'example') return null;
  return {
    code: whole(f.code, 1, 1e9) ? f.code : null, name, category, nav: f.nav, navDate: words(f.navDate, 10), regularNav: between(f.regularNav, 0.0001, 1e7) ? f.regularNav : null,
    gap: f.gap, gapYears: f.gapYears, from: f.from, rate: f.rate, shares: f.shares,
  };
}

function runOf(v: unknown): Run | null {
  const r = v as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return null;
  const fund = fundOf(r.fund), stage = STAGES.find(s => s === r.stage);
  if (!fund || !stage || !whole(r.amount, LEAST, MOST) || !whole(r.years, 1, 40)) return null;
  const chosen = Object.fromEntries(Object.entries(ANSWERS).filter(([k, list]) => (list as readonly unknown[]).includes(r[k])).map(([k]) => [k, r[k]])) as Chosen;
  const run: Run = {
    ...chosen, purpose: words(r.purpose, 80) ?? 'A rehearsal', goal: whole(r.goal, 1, 1e9) ? r.goal : null, fund, amount: r.amount, years: r.years, stage,
    day: whole(r.day, 1, 28) ? r.day : 5, payday: whole(r.payday, 0, 28) ? r.payday : 1, raise: r.raise === 5 || r.raise === 10 ? r.raise : 0,
  };
  return { ...run, stage: reach(run, stage) };
}

/** What was saved, keeping every part that still makes sense. */
export function parseSaved(raw: string | null): Saved {
  try {
    const s = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (!s || typeof s !== 'object') return emptySaved();
    const now = runOf(s.now);
    return {
      v: 1, now, been: s.been === true || now?.stage === 'done',
      checks: Array.isArray(s.checks) ? CHECKS.map(c => c.id).filter(id => (s.checks as unknown[]).includes(id)) : [],
    };
  } catch {
    return emptySaved();
  }
}

/** Whether a step's questions are answered, so that the next one can open. */
export function answered(r: Run, stage: Stage): boolean {
  if (stage === 'kyc') return !!r.kyc;
  if (stage === 'where') return !!r.place;
  if (stage === 'plan') return !!r.pick;
  if (stage === 'pay') return !!r.mode && (r.mode === 'once' || !!r.limit);
  return stage === 'first' ? !!r.when : true;
}

/** The furthest step up to `stage` whose earlier ones are all answered. */
const reach = (r: Run, stage: Stage): Stage => STAGES.slice(0, STAGES.indexOf(stage)).find(s => !answered(r, s)) ?? stage;

export const start = (s: Saved, r: Pick<Run, 'purpose' | 'goal' | 'fund' | 'amount' | 'years' | 'mode'>): Saved => ({ ...s, now: { ...r, stage: 'kyc', day: 5, payday: 1, raise: 10 } });

/** Forward or back. Back from the first step ends the rehearsal. */
export function move(s: Saved, by: 1 | -1): Saved {
  if (!s.now) return s;
  const at = STAGES.indexOf(s.now.stage), to = STAGES[at + by];
  if (!to) return by < 0 ? { ...s, now: null } : s;
  if (by > 0 && !answered(s.now, s.now.stage)) return s;
  return { ...s, been: s.been || to === 'done', now: { ...s.now, stage: to } };
}

/** The part of a plan a first SIP goes into: one fund, of the largest kind in whatever most of the money goes into. */
export function mainPart<P extends { asset: string; kind: string; amount: number }>(parts: P[], known: (kind: string) => boolean): P | null {
  const funds = parts.filter(p => known(p.kind) && p.amount >= LEAST), all = (p: P) => funds.reduce((x, f) => (f.asset === p.asset ? x + f.amount : x), 0);
  return [...funds].sort((a, b) => all(b) - all(a) || b.amount - a.amount)[0] ?? null;
}
/** The address that opens the rehearsal on a plan: the other way round from `asked`. */
export const planQuery = (part: { kind: string; amount: number }, years: number): string =>
  `?amount=${Math.min(MOST, Math.round(part.amount))}&years=${Math.min(40, Math.max(1, Math.round(years)))}&kind=${encodeURIComponent(part.kind)}`;

/** A rehearsal asked for in the address: ?goal=1, ?fund=119551, or ?amount=5000&years=7&kind=Flexi Cap Fund. */
export function asked(p: { get(k: string): string | null } | null): { goal: number | null; fund: number | null; amount: number | null; years: number | null; kind: string | null } {
  const n = (k: string, lo: number, hi: number) => { const v = Number(p?.get(k) || NaN); return whole(v, lo, hi) ? v : null; };
  return { goal: n('goal', 1, 1e9), fund: n('fund', 1, 1e9), amount: n('amount', LEAST, MOST), years: n('years', 1, 40), kind: words(p?.get('kind'), 60) };
}

// ── names ───────────────────────────────────────────────────────────────────

/** Four ways one fund's name turns up in a list, in an order that gives nothing away. */
export const NAMES: { id: PlanPick; end: string }[] = [
  { id: 'plain', end: 'Growth' }, { id: 'idcw', end: 'Direct Plan - IDCW Payout' }, { id: 'regular', end: 'Regular Plan - Growth' }, { id: 'direct', end: 'Direct Plan - Growth' },
];
export const planName = (fund: string, pick: PlanPick): string => `${fund} - ${NAMES.find(n => n.id === pick)!.end}`;
/** The one without a word is a regular plan here, as such names nearly always are. */
export const paysCommission = (p: PlanPick): boolean => p === 'plain' || p === 'regular';

/** The middle of the gaps measured for similar funds. */
export function middle(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// ── days ────────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
export const plusDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const weekend = (day: string): boolean => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
export type Shut = (day: string) => boolean;

/** This day if fund houses work on it, or the next one they do. */
export function workingFrom(day: string, shut: Shut): string {
  let d = day;
  while (weekend(d) || shut(d)) d = plusDays(d, 1);
  return d;
}
/** The `n`th working day after this one. */
export function workingAfter(day: string, n: number, shut: Shut): string {
  let d = day;
  for (let k = 0; k < n; k++) d = workingFrom(plusDays(d, 1), shut);
  return d;
}

/** The first SIP date at least `lead` days away, and the working day it is taken on. */
export function firstDate(dayOfMonth: number, today: string, shut: Shut, lead = 7): { asked: string; taken: string } {
  const from = plusDays(today, lead), [y, m, d] = from.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + (d > dayOfMonth ? 1 : 0), dayOfMonth)).toISOString().slice(0, 10);
  return { asked: date, taken: workingFrom(date, shut) };
}

/** Days from being paid to the SIP date, over the end of a month where need be. */
export const sincePay = (day: number, payday: number): number => (payday === 0 ? day : (day - payday + 30) % 30);

/** Liquid and overnight funds have a rule of their own: the money by 1:30 pm buys at the NAV of the day before. That can be a Sunday:
 *  they have one for every calendar day. */
export const isLiquid = (category: string): boolean => /^(liquid|overnight)\b/i.test(category);

export interface Pricing { sent: string; navDay: string; missed: boolean }

/** Which day's NAV a purchase gets. The order goes in on `today` or the next working day; `late` is an order before the
 *  cut-off whose money arrives after it, `weekend` one made on the Saturday after. */
export function pricing(when: When, today: string, liquid: boolean, shut: Shut): Pricing {
  const first = workingFrom(today, shut);
  if (when === 'weekend') {
    let sat = first;
    while (new Date(`${sat}T00:00:00Z`).getUTCDay() !== 6) sat = plusDays(sat, 1);
    const next = workingFrom(sat, shut);
    return { sent: sat, navDay: liquid ? plusDays(next, -1) : next, missed: true };
  }
  const credited = when === 'late' ? workingAfter(first, 1, shut) : first;
  return { sent: first, navDay: liquid ? plusDays(credited, -1) : credited, missed: when === 'late' };
}

/** The monthly consolidated account statement for a purchase on this day is due by the 15th of the month after. */
export function statementBy(day: string): string {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m, 15)).toISOString().slice(0, 10);
}

// ── money ───────────────────────────────────────────────────────────────────

const r2 = (x: number) => Math.round(x * 100) / 100;

/** What an instalment buys: stamp duty comes out first, and units are counted to three decimals. */
export function buys(amount: number, nav: number): { stamp: number; units: number } {
  const stamp = r2(amount * STAMP);
  return { stamp, units: Math.floor(((amount - stamp) / nav) * 1000 + 1e-6) / 1000 };
}

export const limitOf = (limit: Limit, amount: number): number => (limit === 'exact' ? amount : limit === 'double' ? amount * 2 : Math.max(100_000, amount * 2));
/** The instalment in a year (0 is the first), raised by so much each year and rounded to ₹10. */
export const raisedTo = (amount: number, pct: number, year: number): number => (year ? Math.round((amount * (1 + pct / 100) ** year) / 10) * 10 : amount);
/** The first year (2 is after one year) whose raised instalment is more than the mandate allows; null when none is. */
export function outgrows(amount: number, pct: number, limit: number, years: number): number | null {
  for (let y = 1; y < years; y++) if (raisedTo(amount, pct, y) > limit) return y + 1;
  return null;
}

/** What a SIP comes to at a steady rate, raised each year. Paid at the start of each month, as the goal planner counts it. */
export function raisedEnd(amount: number, pct: number, years: number, rate: number): { put: number; value: number } {
  const m = (1 + rate) ** (1 / 12);
  let put = 0, value = 0;
  for (let k = 0; k < Math.round(years * 12); k++) {
    const pay = raisedTo(amount, pct, Math.floor(k / 12));
    put += pay;
    value = (value + pay) * m;
  }
  return { put, value };
}

/** What `count` missed instalments from month `from` (0 is the first) would have come to by the end. */
export function missed(amount: number, count: number, from: number, years: number, rate: number): number {
  const months = Math.round(years * 12);
  let v = 0;
  for (let k = from; k < Math.min(months, from + count); k++) v += amount * (1 + rate) ** ((months - k) / 12);
  return v;
}

export interface Sale { put: number; value: number; load: number; loaded: number; short: number; long: number }

/** Selling everything a few days after `months` instalments were made. Each instalment has a clock of its own, for the exit
 *  load and for tax. `longAfter` is the months after which a gain is long-term, null when it never is. `once` is a single payment. */
export function sale(amount: number, months: number, rate: number, longAfter: number | null, once = false, load = EXAMPLE_LOAD): Sale {
  const out: Sale = { put: 0, value: 0, load: 0, loaded: 0, short: 0, long: 0 };
  for (let k = 0; k < (once ? 1 : months); k++) {
    const age = months - k, value = amount * (1 + rate) ** (age / 12), charge = age < load.months ? (value * load.pct) / 100 : 0;
    out.put += amount;
    out.value += value;
    out.load += charge;
    if (charge) out.loaded++;
    out[longAfter !== null && age >= longAfter ? 'long' : 'short'] += value - charge - amount;
  }
  return out;
}
export const sellAfter = (s: Sell, years: number): number => (s === 'early' ? 8 : s === 'two' ? 24 : years * 12);
