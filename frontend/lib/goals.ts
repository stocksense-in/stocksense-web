// Goal-based investing: what a goal will cost, the monthly SIP that reaches it, how to split the
// money by horizon and risk, and which kinds of fund fit. Pure, tested in lib/goals.test.ts.
// Planning rates are assumptions, not forecasts; the page shows what happens if returns are lower.

export type GoalKind = 'emergency' | 'house' | 'education' | 'car' | 'retirement' | 'wealth' | 'other';
export type Risk = 'conservative' | 'moderate' | 'aggressive';

export interface Goal {
  id: number;
  kind: GoalKind;
  name: string;
  target: number;  // in today's rupees
  years: number;   // until the money is needed
  saved: number;   // already set aside for it
  track?: Track;   // set once it is being followed (lib/goalTrack.ts); absent in goals saved before that
}

/** One line someone enters: what the goal's money was worth that day and everything put in until then. `shares` is the part
 *  of the value in shares and share funds, when they know it; absent in updates saved before it was asked. */
export interface TrackUpdate { on: string; value: number; put: number; shares?: number }

/** A plan being followed. It is fixed when it starts, so that later figures have something to be compared with. */
export interface Track {
  began: string;   // when they first started; stays when the plan is changed
  from: string;    // the day this plan runs from
  by: string;      // the day the money is needed
  cost: number;    // what it will cost by then, in rupees of that day
  lump: number;    // what the money was worth on `from`
  put: number;     // what had been put in by `from`
  sip: number;     // planned a month
  risk: Risk;
  seen: { target: number; years: number; saved: number }; // the goal's own fields at that point, to notice a change made elsewhere
  updates: TrackUpdate[]; // oldest first, one a day
  holds: string[]; // what they own that belongs to this goal: "fund:119551", "stock:TCS"
  looked?: string; // the day of the last yearly look; absent until the first
}
export const MAX_UPDATES = 240;

export interface GoalsState { version: 1; goals: Goal[]; nextId: number; monthlyBudget: number | null }

export const KINDS: { id: GoalKind; label: string; years: number; target: number }[] = [
  { id: 'emergency', label: 'Emergency fund', years: 1, target: 300_000 },
  { id: 'house', label: 'Home down payment', years: 7, target: 2_000_000 },
  { id: 'education', label: "Child's education", years: 12, target: 2_500_000 },
  { id: 'car', label: 'Car', years: 4, target: 800_000 },
  { id: 'retirement', label: 'Retirement', years: 25, target: 15_000_000 }, // ~25 years of ₹50,000 a month
  { id: 'wealth', label: 'Grow wealth', years: 10, target: 1_000_000 },
  { id: 'other', label: 'Something else', years: 5, target: 500_000 },
];

export const INFLATION = 0.06;            // long-run consumer inflation in India, roughly
export const RATES = { equity: 0.11, debt: 0.07, gold: 0.08 }; // planning rates a year
export const LOWER_BY = 0.02;             // the "if returns are lower" case
export const MAX_GOALS = 10;
const RISK_IDS: readonly string[] = ['conservative', 'moderate', 'aggressive'] satisfies Risk[];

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

/** What `today` rupees will cost in `years`. */
export function futureCost(today: number, years: number, inflation = INFLATION): number {
  return today * (1 + inflation) ** years;
}

/** What ₹1 becomes after each month of `months`, as the mix moves from shares to bonds near the date.
 *  Money for a goal seven years away holds shares now and none in its last three years, so it can't
 *  earn today's rate all the way. `mixAt` is the mix with that many years left. */
export function growthPath(months: number, mixAt: (yearsLeft: number) => Mix, lowerBy = 0): number[] {
  const g = [1];
  for (let k = 0; k < months; k++) g.push(g[k] * (1 + mixRate(mixAt((months - k) / 12), lowerBy)) ** (1 / 12));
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
export const PLANNER = { mix, growthPath, lowerBy: LOWER_BY, inflation: INFLATION };
export type Planner = typeof PLANNER;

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
  sipIfLower: number;    // if every asset returns LOWER_BY less a year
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

/** What a plan for this money would put into companies they pick, in rupees; and when that is nothing, why. */
export function inCompanies(amount: number, years: number, risk: Risk, monthly = false): { rupees: number; why: 'soon' | 'time' | 'risk' | 'size' | null } {
  const from = startYears(years, risk), equity = amount * mix(from, risk).equity;
  const share = directShare(from, risk, monthly ? 0 : equity, monthly ? equity : 0);
  return { rupees: Math.round(equity * share), why: share > 0 ? null : equity === 0 ? 'soon' : from < 5 ? 'time' : risk === 'conservative' ? 'risk' : 'size' };
}

export function plan(goal: Goal, risk: Risk): Plan {
  const m = mix(goal.years, risk, goal.kind);
  const cost = futureCost(goal.target, goal.years);
  const months = Math.round(goal.years * 12), mixAt = (left: number) => mix(left, risk, goal.kind);
  const g = growthPath(months, mixAt);
  const sip = sipFor(cost, goal.saved, g);
  const sipIfLower = sipFor(cost, goal.saved, growthPath(months, mixAt, LOWER_BY));
  return {
    cost, mix: m, sip, sipIfLower,
    invested: goal.saved + sip * months,
    directStocks: directShare(goal.years, risk, goal.saved * m.equity, sip * m.equity),
  };
}

export function emptyState(): GoalsState {
  return { version: 1, goals: [], nextId: 1, monthlyBudget: null };
}

export function addGoal(s: GoalsState, kind: GoalKind): GoalsState {
  if (s.goals.length >= MAX_GOALS) return s;
  const k = KINDS.find(x => x.id === kind) ?? KINDS[KINDS.length - 1];
  const goal: Goal = { id: s.nextId, kind: k.id, name: k.label, target: k.target, years: k.years, saved: 0 };
  return { ...s, goals: [...s.goals, goal], nextId: s.nextId + 1 };
}

export function updateGoal(s: GoalsState, id: number, patch: Partial<Omit<Goal, 'id'>>): GoalsState {
  return { ...s, goals: s.goals.map(g => (g.id === id ? clean({ ...g, ...patch }) : g)) };
}

export function removeGoal(s: GoalsState, id: number): GoalsState {
  return { ...s, goals: s.goals.filter(g => g.id !== id) };
}

function clean(g: Goal): Goal {
  const num = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
  return { ...g, name: String(g.name).slice(0, 60), target: num(g.target, 0, 1e11), years: num(Math.round(g.years), 1, 50), saved: num(g.saved, 0, 1e11) };
}

export function parse(raw: string | null): GoalsState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.version !== 1 || !Array.isArray(v.goals)) return null;
    const goals: Goal[] = v.goals
      .filter((g: Goal) => g && Number.isInteger(g.id) && KINDS.some(k => k.id === g.kind))
      .slice(0, MAX_GOALS)
      .map((g: Goal) => {
        const track = parseTrack(g.track);
        return clean({ id: g.id, kind: g.kind, name: g.name ?? '', target: +g.target, years: +g.years, saved: +g.saved, ...(track && { track }) });
      });
    // One holding belongs to one goal: the first that claims it.
    const taken = new Set<string>();
    for (const { track } of goals) {
      if (!track) continue;
      track.holds = track.holds.filter(k => !taken.has(k));
      track.holds.forEach(k => taken.add(k));
    }
    const nextId = Math.max(Number.isInteger(v.nextId) ? v.nextId : 1, ...goals.map(g => g.id + 1));
    const budget = Number.isFinite(v.monthlyBudget) && v.monthlyBudget > 0 ? v.monthlyBudget : null;
    return { version: 1, goals, nextId, monthlyBudget: budget };
  } catch {
    return null;
  }
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const isRupees = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e13;

/** Updates in order, one a day (the last entered wins), the oldest dropped when there are too many. */
export function tidyUpdates(updates: TrackUpdate[]): TrackUpdate[] {
  const byDay = new Map(updates.map(u => [u.on, u]));
  return [...byDay.values()].sort((a, b) => a.on.localeCompare(b.on)).slice(-MAX_UPDATES);
}

/** A saved plan being followed, or null when it can't be trusted: the goal itself still loads. */
function parseTrack(v: unknown): Track | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Track;
  if (!isDay(t.from) || !isDay(t.by) || t.by <= t.from || !RISK_IDS.includes(t.risk)) return null;
  if (![t.cost, t.lump, t.put, t.sip].every(isRupees) || t.cost <= 0) return null;
  const seen = t.seen;
  if (!seen || ![seen.target, seen.years, seen.saved].every(isRupees)) return null;
  const updates = (Array.isArray(t.updates) ? t.updates : [])
    .filter(u => u && isDay(u.on) && isRupees(u.value) && isRupees(u.put)).map(u => ({ on: u.on, value: u.value, put: u.put, ...(isRupees(u.shares) && { shares: Math.min(u.shares, u.value) }) }));
  const holds = (Array.isArray(t.holds) ? t.holds : []).filter(k => typeof k === 'string' && /^(stock|fund):[A-Z0-9&_-]{1,20}$/.test(k));
  return {
    began: isDay(t.began) && t.began <= t.from ? t.began : t.from, from: t.from, by: t.by, cost: t.cost, lump: t.lump, put: t.put, sip: t.sip, risk: t.risk,
    seen: { target: seen.target, years: seen.years, saved: seen.saved }, updates: tidyUpdates(updates), holds: [...new Set(holds)],
    ...(isDay(t.looked) && { looked: t.looked }),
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
