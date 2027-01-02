// Goal-based investing: what a goal will cost, the monthly SIP that reaches it, how to split the
// money by horizon and risk, and which kinds of fund fit. Pure, tested in lib/goals.test.ts.
// Planning rates are assumptions, not forecasts; beside them the pages show what a bad stretch of the past would leave.
// Goals as they are saved are in lib/goalsSaved.ts, and can be had from here too.
import { addGoal, updateGoal, type Goal, type GoalKind, type GoalsState, type Risk } from './goalsSaved.ts';

export * from './goalsSaved.ts';

export const INFLATION = 0.06;            // long-run consumer inflation in India, roughly
/** India's consumer prices in December 2025, the last month of the series that has 2012 as 100 (towns and villages together): school
 *  and college costs, and everything. So close that a goal for education rises by INFLATION too. Sources in docs/course-sources.md. */
export const PRICES = { from: 2012, to: 2025, education: 196.0, all: 198.0 };
export const RATES = { equity: 0.11, debt: 0.07, gold: 0.08 }; // planning rates a year

/** The bad case: points a year under the planning rate that at most 1 in 10 past stretches fell below, by the years the money
 *  is in shares (down, from 1) and the part of it in shares (across). Past the last line it stays as it is there. From
 *  `python -m stocksense bad-case`; the rule and its limits are in ml/reports/bad-case-2026-12.md. */
export const BAD_PARTS = [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1];
export const BAD_POINTS = [
  [2.5, 4.5, 8.5, 11.5, 15, 18, 22],
  [2, 2.5, 4.5, 6, 8, 10, 13],
  [2, 2, 3, 4, 5.5, 7, 8.5],
  [2, 2, 2.5, 3, 4, 5, 6.5],
  [2, 2, 2, 2.5, 3.5, 4, 5.5],
  [2, 2, 2, 2, 3, 3.5, 4.5],
  [2, 2, 2, 2, 2.5, 3, 4],
  [2, 2, 2, 2, 2, 2.5, 3.5],
  [2, 2, 2, 2, 2, 2.5, 3],
];
/** The records behind it: whole years since October 2007, and the longest stretch they hold twice without overlap. */
export const BAD_YEARS = 19, BAD_LONGEST = 9;
/** The one figure used for everything before that, kept to show people what changed. */
export const FLAT = 0.02;


export interface Mix { equity: number; debt: number; gold: number } // fractions adding to 1

/** Shorter goals hold less equity: shares can fall 30% or more and take years to recover. An
 *  emergency fund is never in shares, however far off it looks: it has to be there on a bad day. */
export function mix(years: number, risk: Risk, kind?: GoalKind): Mix {
  const r = risk === 'conservative' ? 0 : risk === 'moderate' ? 1 : 2;
  let equity: number;
  if (years < 3 || kind === 'emergency') equity = 0;
  else if (years < 5) equity = [0.2, 0.35, 0.5][r];
  else if (years < 8) equity = [0.4, 0.55, 0.7][r];
  else equity = [0.55, 0.7, 0.85][r];
  const gold = years < 3 || kind === 'emergency' ? 0 : equity >= 0.7 ? 0.05 : 0.1;
  return { equity, gold, debt: round4(1 - equity - gold) };
}

/** The years to plan the mix for on the day money goes in. Five years away is under five tomorrow, so a goal on the edge
 *  gets the mix it will really have (lib/goalTrack.ts glide() does the same), not one that lasts a day. */
export function startYears(years: number, risk: Risk, kind?: GoalKind): number {
  const soon = years - 0.5 / 12;
  return soon > 0 && mix(soon, risk, kind).equity !== mix(years, risk, kind).equity ? soon : years;
}

/** Yearly planning return of a mix, with every asset `lowerBy` worse. */
export function mixRate(m: Mix, lowerBy = 0): number {
  return m.equity * (RATES.equity - lowerBy) + m.debt * (RATES.debt - lowerBy) + m.gold * (RATES.gold - lowerBy);
}

/** How far under its planning rate a mix is in the bad case, as a fraction a year, between the lines of BAD_POINTS. */
export type Off = (years: number, equity: number) => number;
export const badOff: Off = (years, equity) => {
  const e = Math.min(1, Math.max(0, equity)), y = Math.min(BAD_POINTS.length, Math.max(1, years)) - 1;
  const i = Math.max(0, BAD_PARTS.findIndex(p => p >= e) - 1), across = (e - BAD_PARTS[i]) / (BAD_PARTS[i + 1] - BAD_PARTS[i]);
  const row = (r: number) => BAD_POINTS[r][i] + (BAD_POINTS[r][i + 1] - BAD_POINTS[r][i]) * across;
  const r = Math.floor(y), down = y - r;
  return (row(r) + (down > 0 ? (row(r + 1) - row(r)) * down : 0)) / 100;
};

/** A bad stretch, from one month of a plan to another: all of it unless said. */
export interface Bad { off: Off; from?: number; to?: number }

/** What `today` rupees will cost in `years`. */
export function futureCost(today: number, years: number, inflation = INFLATION): number {
  return today * (1 + inflation) ** years;
}

/** Why a goal for education uses the same yearly rise as the rest, and what to do about a college that is dearer. */
export function feesNote(): string {
  const a = Math.round(((PRICES.education / 100) ** (1 / (PRICES.to - PRICES.from + 0.5)) - 1) * 100);
  return `In India’s official figures, education costs rose about as fast as all prices from ${PRICES.from} to ${PRICES.to}: near ${a}% a year each. One college can raise its fees faster, so ask what it charged a few years ago.`;
}

/** What ₹1 becomes after each month of `months`, as the mix moves from shares to bonds near the date.
 *  Money for a goal seven years away holds shares now and none in its last three years, so it can't
 *  earn today's rate all the way. `mixAt` is the mix with that many years left. With `bad`, the stretch it names goes
 *  badly, and the path ends there: how badly depends on how long that stretch holds shares, not on the whole plan. */
export function growthPath(months: number, mixAt: (yearsLeft: number) => Mix, bad?: Bad): number[] {
  const from = bad?.from ?? 0, to = bad?.to ?? months, end = Math.min(months, Math.ceil(to));
  const mixes = Array.from({ length: end }, (_, k) => mixAt((months - k) / 12));
  const held = mixes.reduce((n, m, k) => (m.equity > 0 && k >= Math.floor(from) ? n + 1 : n), 0) / 12;
  const g = [1];
  let was: Mix | null = null, each = 1;
  for (const [k, m] of mixes.entries()) {
    if (!was || m.equity !== was.equity || m.gold !== was.gold || m.debt !== was.debt) {
      each = (1 + mixRate(m, bad?.off(m.equity > 0 ? held : (to - from) / 12, m.equity))) ** (1 / 12);
      was = m;
    }
    g.push(g[k] * each);
  }
  return g;
}

/** Value at the end of a growth path of `sip` a month (paid at the start of each month) and a sum now. */
export function reaches(sip: number, lump: number, g: number[]): number {
  const end = g[g.length - 1];
  let each = 0;
  for (let k = 0; k < g.length - 1; k++) each += end / g[k];
  return lump * end + sip * each;
}

/** The monthly SIP that reaches `target` (future rupees) along a growth path, after what `lump` grows to. */
export function sipFor(target: number, lump: number, g: number[]): number {
  const gap = target - reaches(0, lump, g), perRupee = reaches(1, 0, g);
  return gap <= 0 ? 0 : perRupee > 0 ? gap / perRupee : gap;
}

/** The mix with `yearsLeft` to go of money that starts out in `held`, with `aside` of it (an emergency
 *  fund) staying out of shares: `held` until the planner's own mix first moves, then the planner's. */
export function heldMix(held: Mix, aside: number, years: number, risk: Risk): (yearsLeft: number) => Mix {
  const first = mix(years, risk);
  return left => {
    const m = mix(left, risk), rest = 1 - aside;
    return left >= years || m.equity === first.equity ? held : { equity: m.equity * rest, gold: m.gold * rest, debt: m.debt * rest + aside };
  };
}

/** The planner's rules, for modules that follow a plan without repeating them. */
export const PLANNER = { mix, growthPath, off: badOff, inflation: INFLATION };
export type Planner = typeof PLANNER;

/** What the bad case is, in words, for a stretch of so many years. */
export function badMeans(years: number): string {
  const less = 'at most 1 in 10 past stretches of this length did worse in the same mix';
  if (years > BAD_LONGEST) return `For a time this long, our figure for a bad stretch is a careful guess. Our records begin in 2007 and don’t hold two separate stretches of over ${BAD_LONGEST} years, so we take off as much a year as for ${BAD_LONGEST}. The worst can be worse.`;
  const n = Math.floor(BAD_YEARS / Math.max(1, years));
  return `Our figure for a bad stretch comes from what happened since 2007: ${less}.${n <= 6 ? ` Those years hold only ${n} separate stretches this long, so it is thin evidence.` : ''} The worst can be worse.`;
}

export interface Category { name: string; why: string }

/** Kinds of mutual fund that suit the horizon (SEBI category names, so they match AMFI's lists). */
export function categories(years: number, risk: Risk, kind?: GoalKind): { equity: Category[]; debt: Category[]; gold: Category[] } {
  if (kind === 'emergency') {
    return { equity: [], gold: [], debt: [{ name: 'Liquid Fund', why: 'An emergency fund must be there any day: very low risk, money back in a day.' }] };
  }
  const debt: Category[] = years < 1
    ? [{ name: 'Liquid Fund', why: 'Money you may need any day: very low risk, withdrawals in a day.' }]
    : years < 3
      ? [{ name: 'Short Duration Fund', why: 'One to three years: steadier than equity, usually ahead of a savings account.' },
        { name: 'Arbitrage Fund', why: 'Low risk and taxed like equity, which helps if you are in a high tax bracket.' }]
      : [{ name: 'Corporate Bond Fund', why: 'The steady part of the mix: high-rated company bonds.' },
        { name: 'Banking and PSU Fund', why: 'Bonds of banks and public sector firms: similar role, a little more conservative.' }];
  const equity: Category[] = [];
  if (years >= 3) {
    equity.push({ name: 'Index Fund (NIFTY 50)', why: 'The 50 largest companies at a low cost. A sound core for almost anyone.' });
    if (years < 5) equity.push({ name: 'Balanced Advantage Fund', why: 'Moves between shares and bonds on its own, which softens falls.' });
  }
  if (years >= 5) {
    equity.push({ name: 'Flexi Cap Fund', why: 'Lets a manager pick across company sizes.' });
    if (risk !== 'conservative') equity.push({ name: 'Mid Cap Fund', why: 'Faster growth in good years, deeper falls in bad ones: a smaller slice.' });
  }
  if (years >= 8 && risk === 'aggressive') {
    equity.push({ name: 'Small Cap Fund', why: 'The most volatile kind: only for long goals and only a small slice.' });
  }
  const gold: Category[] = years >= 3 ? [{ name: 'Gold ETF / Gold Fund', why: 'Often rises when shares fall, so a little steadies the whole.' }] : [];
  return { equity, debt, gold };
}

export interface Plan {
  cost: number;          // in future rupees
  mix: Mix;              // today's; it moves to bonds as the date nears, and the SIP counts that
  sip: number;
  sipIfBad: number;      // if it goes as badly as BAD_POINTS says
  invested: number;      // what you put in, SIPs plus what's saved
  directStocks: number;  // fraction of the equity part that could go into direct stocks
}

/** Direct stocks only for long goals and amounts large enough to spread over several companies. */
export function directShare(years: number, risk: Risk, equityRupeesNow: number, equitySipMonthly: number): number {
  if (years < 5 || risk === 'conservative') return 0;
  const sizable = equityRupeesNow >= 100_000 || equitySipMonthly >= 10_000;
  if (!sizable) return 0;
  return risk === 'aggressive' ? 0.3 : 0.2;
}

/** The rules splitMoney() in lib/invest.ts works from, for every page that splits an amount. */
export const SPLIT_RULES = { startYears, mix, categories, directShare };

/** What a plan for this money would put into companies they pick, in rupees; and when that is nothing, why. */
export function inCompanies(amount: number, years: number, risk: Risk, monthly = false): { rupees: number; why: 'soon' | 'time' | 'risk' | 'size' | null } {
  const whole = (v: number) => Math.floor((v + 1e-6) / 100) * 100; // hundreds, as splitMoney() in lib/invest.ts has them
  const from = startYears(years, risk), equity = whole(amount * mix(from, risk).equity);
  const share = directShare(from, risk, monthly ? 0 : equity, monthly ? equity : 0);
  return { rupees: whole(equity * share), why: share > 0 ? null : equity === 0 ? 'soon' : from < 5 ? 'time' : risk === 'conservative' ? 'risk' : 'size' };
}

/** No goal has a part in companies they pick, so far as each one's split shows (GoalsPage). False without a goal. */
export const fundsOnly = (goals: Goal[], risk: Risk): boolean => goals.length > 0 && goals.every(g => {
  if (g.kind === 'emergency') return true;
  const r = g.track?.risk ?? risk, sip = g.track ? g.track.sip : monthlySip(plan(g, r).sip);
  return inCompanies(sip > 0 ? sip : g.track?.lump ?? g.saved, g.years, r, sip > 0).rupees === 0;
});

export function plan(goal: Goal, risk: Risk, off: Off = badOff): Plan {
  const m = mix(goal.years, risk, goal.kind);
  const cost = futureCost(goal.target, goal.years);
  const months = Math.round(goal.years * 12), mixAt = (left: number) => mix(left, risk, goal.kind);
  const g = growthPath(months, mixAt);
  const sip = sipFor(cost, goal.saved, g);
  const sipIfBad = sipFor(cost, goal.saved, growthPath(months, mixAt, { off }));
  return {
    cost, mix: m, sip, sipIfBad,
    invested: goal.saved + sip * months,
    directStocks: directShare(goal.years, risk, goal.saved * m.equity, sip * m.equity),
  };
}

function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

/** A monthly amount as people would set it up: up to the next ₹100, so that following it doesn't fall a little short. */
export function monthlySip(sip: number): number {
  return sip > 0 ? Math.max(100, Math.ceil(sip / 100 - 1e-6) * 100) : 0;
}

/** The order to fund goals in when there isn't enough for all: the emergency fund, then the soonest.
 *  `needs` are the monthly amounts, in the order of `goals`; `gets` never adds up to more than `budget`. */
export function fundInOrder(goals: Goal[], needs: number[], budget: number): { goal: Goal; need: number; gets: number }[] {
  let left = Math.max(0, budget);
  return goals.map((goal, i) => ({ goal, need: needs[i] ?? 0 }))
    .sort((a, b) => Number(b.goal.kind === 'emergency') - Number(a.goal.kind === 'emergency') || a.goal.years - b.goal.years)
    .map(x => {
      const gets = Math.min(left, x.need);
      left -= gets;
      return { ...x, gets };
    });
}

/** What a sum now and an amount a month reach at the planning rates, in today's rupees (as Goal.target
 *  is), rounded down to ₹100 so the goal made from it asks for no more than was put in. */
export function aimFor(lump: number, sip: number, years: number, risk: Risk, kind?: GoalKind): number {
  const later = reaches(sip, lump, growthPath(Math.round(years * 12), left => mix(left, risk, kind)));
  return Math.floor(later / futureCost(1, years) / 100) * 100;
}

/** What less a month than a goal needs still does: the part of it reached by the date, in today's rupees, and the years
 *  until it pays for all of it. Null when it never does, because the price rises faster than the money grows. */
export function withLess(goal: Goal, monthly: number, risk: Risk): { aim: number; years: number | null } {
  let years: number | null = null;
  for (let y = goal.years; y <= 50 && years === null; y++) if (monthlySip(plan({ ...goal, years: y }, risk).sip) <= monthly) years = y;
  return { aim: aimFor(goal.saved, monthly, goal.years, risk, goal.kind), years };
}

/** Years until `monthly` fills an emergency fund, whose cost rises with prices as any goal's does. Null when it never does. */
export function fundYears(target: number, saved: number, monthly: number, risk: Risk): number | null {
  return withLess({ id: 0, kind: 'emergency', name: '', target, saved, years: 1 }, monthly, risk).years;
}

/** What lib/money.ts adds a person's money up with. */
export const MONEY_RULES = { plan, monthlySip, fundInOrder, withLess, planner: PLANNER };

/** A plan from the "An amount" page, to be kept as goals. */
export interface PlanToSave {
  emergency?: { target: number; saved: number; years: number };
  invested?: { target: number; saved: number; years: number };
  budget?: number; // a month; kept only when none is set yet and no other goal wants money: it is this plan's alone
}

/** Adds the plan to the goals, updating an emergency fund that is already there. `id` is the goal to
 *  open. Null when there is no room for it (MAX_GOALS). */
export function savePlan(s: GoalsState, p: PlanToSave): { state: GoalsState; id: number } | null {
  let state = s, id: number | null = null;
  const add = (kind: GoalKind): number | null => {
    const next = addGoal(state, kind);
    if (next === state) return null;
    const made = state.nextId;
    state = next;
    return made;
  };
  if (p.emergency) {
    const { target, saved, years } = p.emergency;
    const there = s.goals.find(g => g.kind === 'emergency');
    id = there?.id ?? add('emergency');
    if (id === null) return null;
    state = updateGoal(state, id, { target, saved, years: there?.years ?? years });
  }
  if (p.invested) {
    id = add('wealth');
    if (id === null) return null;
    state = updateGoal(state, id, p.invested);
  }
  if (id === null) return null;
  return { state: p.budget && state.monthlyBudget === null && s.goals.every(g => g.kind === 'emergency') ? { ...state, monthlyBudget: p.budget } : state, id };
}
