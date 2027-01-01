// Where a person's money adds up: what they can put away each month and what they have now, how much of each their goals ask for
// or hold, and what is left. Nothing new is counted here: the monthly amount is the goals' `monthlyBudget`, the sum they have is
// the profile's `capital`, and each goal keeps its own. When two of those disagree, now() says so and the person chooses.
// The planner's rules come in as an argument, so this file has no value imports. Pure, tested in lib/money.test.ts.
import type { Goal, GoalsState, Planner, Risk } from './goals';

/** MONEY_RULES in lib/goals.ts with lib/goalTrack.ts beside it. */
export interface Rules {
  plan: typeof import('./goals').plan; monthlySip: typeof import('./goals').monthlySip;
  fundInOrder: typeof import('./goals').fundInOrder; withLess: typeof import('./goals').withLess;
  setAside: typeof import('./goalTrack').setAside; monthsBetween: typeof import('./goalTrack').monthsBetween;
  inTodaysMoney: typeof import('./goalTrack').inTodaysMoney; planner: Planner;
}

/** Money set aside for the years a goal is far off or has no date of its own, and the fund for a bad day. */
export type Group = 'safety' | 'dated' | 'long';
export const groupOf = (g: Goal): Group => (g.kind === 'emergency' ? 'safety' : g.kind === 'wealth' || g.kind === 'retirement' ? 'long' : 'dated');

/** What a goal asks for a month: its own plan's amount while it is followed, until its date; else what it would take. */
export const needOf = (g: Goal, risk: Risk, day: string, r: Rules): number =>
  (g.track ? (day >= g.track.by ? 0 : g.track.sip) : r.monthlySip(r.plan(g, risk).sip));

/** A goal as it stands today. One that is followed has moved on from the figures it was made with. */
export function asToday(g: Goal, day: string, r: Rules): Goal {
  if (!g.track) return g;
  const { track, ...rest } = g;
  return { ...rest, target: r.inTodaysMoney(track.cost, track.by, day, r.planner), saved: r.setAside(g), years: Math.max(1, r.monthsBetween(day, track.by)) / 12 };
}

// ── each month ──────────────────────────────────────────────────────────────

export interface Part { goal: Goal; need: number; gets: number }
/** given + left = budget, and given + short = asked. Without a budget nothing is left or short: nobody has said. */
export interface Month { budget: number | null; asked: number; given: number; left: number; short: number; parts: Part[] }

/** The monthly amount over the goals, the emergency fund first and then the soonest (fundInOrder). */
export function month(goals: Goal[], budget: number | null, risk: Risk, day: string, r: Rules): Month {
  const needs = goals.map(g => needOf(g, risk, day, r)), asked = needs.reduce((a, v) => a + v, 0);
  const parts = r.fundInOrder(goals.map(g => asToday(g, day, r)), needs, budget ?? asked)
    .map(p => ({ ...p, goal: goals.find(g => g.id === p.goal.id)! }));
  const given = parts.reduce((a, p) => a + p.gets, 0);
  return { budget, asked, given, left: budget === null ? 0 : Math.max(0, budget - given), short: Math.max(0, asked - given), parts };
}

/** What of the monthly amount no goal has asked for. The emergency fund isn't counted, because a plan from Money to invest fills
 *  that same fund; `except` is the goal that plan was saved as. */
export const unpromised = (m: Month, except?: number): number | null =>
  (m.budget === null ? null : Math.max(0, m.budget - m.parts.reduce((a, p) => a + (p.goal.kind === 'emergency' || p.goal.id === except ? 0 : p.need), 0)));

/** One goal changed, and everything fits. */
export interface Fix {
  goal: Goal; need: number;
  room: number;         // a month for it, in whole hundreds, with every other goal paid in full
  years: number | null; // from today until that pays for all of it; null when it never does
  aim: number | null;   // or what it pays for by the same date, in today's money
}

/** One goal alone isn't asked to shrink to less than this part of itself: that would fit, and be no goal any more. */
export const LEAST_LEFT = 0.25;
const hundreds = (v: number) => Math.floor((v + 1e-6) / 100) * 100;

/** What `room` a month does for a goal. An emergency fund may take longer, and is never made smaller. Null when it does nothing. */
function fixFor({ goal, need }: Part, room: number, risk: Risk, day: string, r: Rules, least = 0): Fix | null {
  const today = asToday(goal, day, r), { aim, years } = r.withLess(today, room, goal.track?.risk ?? risk);
  const fix = { goal, need, room, years: years !== null && years > today.years ? years : null, aim: goal.kind !== 'emergency' && aim > 0 && aim >= today.target * least && aim < today.target ? aim : null };
  return fix.years === null && fix.aim === null ? null : fix;
}

/** The goals that could each make everything fit by themselves, those that can wait longest first and the emergency fund last.
 *  Empty when everything fits, and when no single change is enough. */
export function fixes(m: Month, risk: Risk, day: string, r: Rules): Fix[] {
  if (m.budget === null || m.short <= 0) return [];
  const spare = m.budget - m.asked;
  return [...m.parts].reverse().flatMap(p => (p.need > 0 && spare + p.need >= 0 ? fixFor(p, hundreds(spare + p.need), risk, day, r, LEAST_LEFT) ?? [] : []));
}

/** Every goal gets a part: the emergency fund what it asks for, up to half as in any plan (splitMoney in lib/invest.ts), and the others the rest in
 *  proportion to what they ask for. With that, each takes longer or aims for less. Empty when a part is too small to do anything. */
export function shareOut(m: Month, risk: Risk, day: string, r: Rules): Fix[] {
  if (m.budget === null || m.short <= 0) return [];
  const asks = m.parts.filter(p => p.need > 0), safe = (p: Part) => p.goal.kind === 'emergency', sum = (ps: Part[]) => ps.reduce((a, p) => a + p.need, 0);
  const safety = sum(asks.filter(safe)), others = sum(asks) - safety;
  if (asks.length < 2) return [];
  const first = others === 0 ? m.budget : Math.min(safety, Math.ceil(m.budget / 2)), rest = m.budget - first;
  const out: Fix[] = [];
  for (const p of asks) {
    const room = Math.min(p.need, hundreds(safe(p) ? (first * p.need) / safety : (rest * p.need) / others));
    if (room >= p.need) continue;
    const fix = room > 0 ? fixFor(p, room, risk, day, r) : null;
    if (!fix) return [];
    out.push(fix);
  }
  return out;
}

// ── now ─────────────────────────────────────────────────────────────────────

/** What someone said is in no goal, and the profile's amount when they said it. Kept with the goals. */
export interface Loose { of: number | null; rest: number }
/** An answer to "is the profile's amount in those goals already?", with what would then be in no goal. */
export interface Answer { id: 'same' | 'apart' | 'before'; rest: number }
/** safety + goals + rest = total. `rest` is null while it isn't known; then it isn't in the total, and `ask` has the answers if we have to choose. */
export interface Now { safety: number; goals: number; rest: number | null; total: number; ask: { profile: number; answers: Answer[] } | null }

/** What they have. `capital` is the profile's amount, or null when they never gave one. That question leaves the emergency fund out, so only the other
 *  goals can hold the same money. */
export function now(goals: Goal[], capital: number | null, loose: Loose | undefined, r: Pick<Rules, 'setAside'>): Now {
  const of = (safe: boolean) => goals.reduce((a, g) => a + ((g.kind === 'emergency') === safe ? r.setAside(g) : 0), 0);
  const safety = of(true), inGoals = of(false);
  const known = (rest: number | null): Now => ({ safety, goals: inGoals, rest, total: safety + inGoals + (rest ?? 0), ask: null });
  if (capital === null) return known(loose?.rest ?? null);
  if (loose && (loose.of === capital || loose.rest === capital)) return known(loose.rest);
  // They said before that the profile's amount is other money than the goals'. A new amount there is still other money.
  if (loose && loose.of !== null && loose.of === loose.rest) return known(capital);
  const ask = (answers: Answer[]): Now => ({ ...known(null), ask: { profile: capital, answers } });
  if (inGoals > 0) return ask([{ id: 'same', rest: Math.max(0, capital - inGoals) }, { id: 'apart', rest: capital }]);
  return loose && loose.of === null ? ask([{ id: 'apart', rest: capital }, { id: 'before', rest: loose.rest }]) : known(capital);
}

export const settle = (s: GoalsState, capital: number | null, rest: number): GoalsState => ({ ...s, loose: { of: capital, rest: Math.max(0, rest) } });

/** After a one-time plan of `amount` became a goal: that much is no longer outside them. `before` is how it stood. While that wasn't known, it still isn't. */
export const placed = (s: GoalsState, before: Now, capital: number | null, amount: number): GoalsState =>
  (before.rest === null ? s : settle(s, capital, before.rest - amount));

/** A goal taken away may have held some of it, so the answer no longer holds. */
export function unsettle(s: GoalsState): GoalsState {
  const out = { ...s };
  delete out.loose;
  return out;
}
