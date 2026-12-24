// "Am I on course?" for a goal: the path a plan expects, what was entered against it, why they differ,
// what would close a gap, and how the mix moves as the date nears. Pure, tested in lib/goalTrack.test.ts.
// The planner's rules come in as an argument (PLANNER in lib/goals.ts), so they live in one place.
//
// The path follows the planner's mix at each point: a goal seven years away holds shares now and none in
// its last three years, so it doesn't earn the first year's rate all the way. plan().sip counts this too.
import type { Holding, HoldingsState, Row } from './checkup';
import type { Goal, GoalKind, GoalsState, Mix, Planner, Risk, Track, TrackUpdate } from './goals';

/** Fewer days than this and a month's timing matters more than anything the figures could show. */
export const EARLY_DAYS = 60;
/** After this long without an update, a gentle reminder. */
export const STALE_DAYS = 35;
/** How far "a later date" looks. */
const MAX_EXTRA_MONTHS = 180;

// ── days and months ─────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
/** The day in India, where the prices are from. */
export const today = (now: Date = new Date()): string => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** The same day `n` months on, or the last day of a shorter month. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Months from a to b, with the part of a month as a fraction. 0 when b isn't later. */
export function monthsBetween(a: string, b: string): number {
  if (b <= a) return 0;
  const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number);
  let whole = (by - ay) * 12 + bm - am;
  if (addMonths(a, whole) > b) whole--;
  const from = addMonths(a, whole);
  return whole + daysBetween(from, b) / daysBetween(from, addMonths(a, whole + 1));
}

// ── the path ────────────────────────────────────────────────────────────────

/** Growth of ₹1 from the start of a plan `total` months long, month by month as its mix changes. */
function growth(total: number, risk: Risk, kind: GoalKind, p: Planner, lowerBy = 0): (t: number) => number {
  const g = p.growthPath(total, left => p.mix(left, risk, kind), lowerBy);
  return t => {
    const at = Math.max(0, Math.min(total, t)), k = Math.floor(at);
    return k === total ? g[total] : g[k] * (g[k + 1] / g[k]) ** (at - k);
  };
}

const total = (t: Pick<Track, 'from' | 'by'>) => Math.max(1, Math.round(monthsBetween(t.from, t.by)));
/** Monthly payments due by `t`: the first on day one, the last a month before the end. */
const paid = (t: number, n: number) => Math.min(n, Math.floor(t) + 1);

function valueAt(t: number, n: number, lump: number, sip: number, g: (t: number) => number): number {
  let v = lump * g(t);
  for (let k = 0; k < paid(t, n); k++) v += (sip * g(t)) / g(k);
  return v;
}

export interface PathPoint { month: number; day: string; low: number; normal: number }

/** The band the plan expects at each month: returns as planned, and LOWER_BY a year lower. */
export function path(t: Track, kind: GoalKind, p: Planner): PathPoint[] {
  const n = total(t), g = growth(n, t.risk, kind, p), l = growth(n, t.risk, kind, p, p.lowerBy);
  return Array.from({ length: n + 1 }, (_, month) => ({
    month, day: month === n ? t.by : addMonths(t.from, month), low: valueAt(month, n, t.lump, t.sip, l), normal: valueAt(month, n, t.lump, t.sip, g),
  }));
}

/** The monthly amount that turns `value` at month `at` into `cost` at the end, or null when no payment is left. */
function needed(cost: number, value: number, at: number, n: number, first: number, g: (t: number) => number): number | null {
  const gap = cost - (value * g(n)) / g(at);
  if (gap <= 0) return 0;
  let each = 0;
  for (let k = first; k < n; k++) each += g(n) / g(k);
  return each > 0 ? gap / each : null;
}

/** Up to the next ₹100, so that following it doesn't fall a little short. */
const upTo100 = (v: number) => (v > 0 ? Math.ceil(v / 100 - 1e-9) * 100 : 0);

// ── starting, updating, changing ────────────────────────────────────────────

/** A goal's plan from `from` until `by`. `lump` is what was set aside on that day. */
export function start(g: Pick<Goal, 'kind' | 'target' | 'years' | 'saved'>, o: { from: string; by: string; cost: number; lump: number; put?: number; risk: Risk }, p: Planner): Track {
  const n = total(o);
  const sip = needed(o.cost, o.lump, 0, n, 0, growth(n, o.risk, g.kind, p)) ?? 0;
  return {
    began: o.from, from: o.from, by: o.by, cost: Math.round(o.cost), lump: o.lump, put: o.put ?? o.lump, sip: upTo100(sip), risk: o.risk,
    seen: { target: g.target, years: g.years, saved: g.saved }, updates: [], holds: [],
  };
}

/** Today's price of something that will cost `cost` on `by`. */
export const inTodaysMoney = (cost: number, by: string, now: string, p: Planner): number => cost / (1 + p.inflation) ** (monthsBetween(now, by) / 12);
export const willCost = (target: number, by: string, now: string, p: Planner): number => target * (1 + p.inflation) ** (monthsBetween(now, by) / 12);

/** The same goal on a changed plan, from today and from the last figures entered. Earlier updates are kept.
 *  The goal's own fields follow, so the classic page shows the same goal. */
export function replan(g: Goal & { track: Track }, o: { target: number; by: string; now: string; risk: Risk }, p: Planner): Goal {
  const old = g.track, last = latest(old);
  const value = last?.value ?? old.lump, put = last?.put ?? old.put;
  const goal: Goal = { ...g, target: Math.round(o.target), years: Math.max(1, Math.min(50, Math.round(monthsBetween(o.now, o.by) / 12))), saved: Math.round(value) };
  const track = start(goal, { from: o.now, by: o.by, cost: willCost(o.target, o.by, o.now, p), lump: value, put, risk: o.risk }, p);
  return { ...goal, track: { ...track, began: old.began, updates: old.updates, holds: old.holds } };
}

/** Whether the goal was changed somewhere that doesn't know about the plan (the classic page, a saved plan). */
export const changedElsewhere = (g: Goal): boolean =>
  !!g.track && (g.target !== g.track.seen.target || g.years !== g.track.seen.years || g.saved !== g.track.seen.saved);

/** The last update of the plan being followed now; one from before it was changed doesn't count twice. */
export const latest = (t: Track): TrackUpdate | null => t.updates.filter(u => u.on >= t.from).at(-1) ?? null;

/** What a goal counts as its own money: the last figure entered when it is followed, else what was saved for it. */
export const setAside = (g: Goal): number => (g.track ? latest(g.track)?.value ?? g.track.lump : g.saved);

/** Everything that should have been put in by a day, counting what was there at the start. */
export function plannedPut(t: Track, on: string): number {
  return on < t.from ? t.put : t.put + t.sip * paid(monthsBetween(t.from, on), total(t));
}

// ── the answer ──────────────────────────────────────────────────────────────

export type CourseState = 'early' | 'behind' | 'on' | 'ahead' | 'past';
export interface Course {
  state: CourseState;
  on: string; value: number; put: number;
  low: number; normal: number;  // the band that day
  plannedPut: number;
  gap: number;        // value less the normal path; fromPut + fromMarket
  fromPut: number;    // because more or less was put in than planned
  fromMarket: number; // because returns were above or below the planning rate
  finish: number;     // on the date, with the planned amount a month from here and planned returns; past it, what there was
  monthsLeft: number;
  years: number;      // of history
  steady: boolean;    // nothing in shares, so its value moves little
}

/** Where the last update stands against the plan, or null before the first. */
export function course(t: Track, kind: GoalKind, now: string, p: Planner): Course | null {
  const last = latest(t);
  if (!last) return null;
  const n = total(t), at = Math.min(n, monthsBetween(t.from, last.on));
  const g = growth(n, t.risk, kind, p), l = growth(n, t.risk, kind, p, p.lowerBy);
  const normal = valueAt(at, n, t.lump, t.sip, g), low = valueAt(at, n, t.lump, t.sip, l);
  const expected = atPlannedReturns(t, n, g, at);
  let finish = (last.value * g(n)) / g(at);
  for (let k = paid(at, n); k < n; k++) finish += (t.sip * g(n)) / g(k);
  // A payment a few days early or late is not a gap.
  const slack = Math.max(t.sip, normal * 0.01);
  const state: CourseState = now >= t.by || last.on >= t.by ? 'past' : daysBetween(t.from, last.on) < EARLY_DAYS ? 'early'
    : last.value < low - slack ? 'behind' : last.value > normal + slack ? 'ahead' : 'on';
  return {
    state, on: last.on, value: last.value, put: last.put, low, normal, plannedPut: plannedPut(t, last.on),
    gap: last.value - normal, fromPut: expected - normal, fromMarket: last.value - expected,
    // Past the date nothing more is coming: what there was is what there is.
    ...(state === 'past' ? { finish: last.value, monthsLeft: 0 } : { finish, monthsLeft: n - at }), years: at / 12, steady: p.mix((n - at) / 12, t.risk, kind).equity === 0,
  };
}

/** What was really put in, had it earned the planning rate. When it went in between two updates isn't
 *  known, so it is spread evenly over the payment days between them. */
function atPlannedReturns(t: Track, n: number, g: (t: number) => number, at: number): number {
  let v = t.lump * g(at), put = t.put, from = -1; // so that day one counts as a payment day
  for (const u of t.updates.filter(x => x.on > t.from)) {
    const to = Math.min(n, monthsBetween(t.from, u.on));
    const days: number[] = [];
    for (let k = Math.floor(from) + 1; k <= to && k < n; k++) days.push(k);
    if (!days.length) days.push(to);
    for (const k of days) v += (((u.put - put) / days.length) * g(at)) / g(k);
    put = u.put;
    from = to;
  }
  return v;
}

/** Enough at the end, give or take half a percent. */
export const enough = (c: Course, t: Track): boolean => c.finish >= t.cost * 0.995;

export interface Options {
  sip: number | null;                             // a month, keeping the date and the target
  later: { by: string; months: number } | null;   // keeping the monthly amount
  smaller: { today: number; then: number } | null; // the target, in today's money and on the date
}

/** What would close the gap, each on its own. Null for one that can't. */
export function options(t: Track, kind: GoalKind, c: Course, now: string, p: Planner): Options {
  const n = total(t), at = n - c.monthsLeft;
  // Past the date, a later one has to lie ahead of today, and payments only start again now.
  const gone = now > t.by ? Math.ceil(monthsBetween(t.by, now)) : 0, next = paid(at, n) + gone;
  const more = needed(t.cost, c.value, at, n, next, growth(n, t.risk, kind, p));
  let later: Options['later'] = null;
  for (let extra = gone + 1; extra <= MAX_EXTRA_MONTHS; extra++) {
    const m = n + extra, g = growth(m, t.risk, kind, p);
    const need = needed(t.cost * (1 + p.inflation) ** (extra / 12), c.value, at, m, next, g);
    if (need !== null && need <= t.sip) { later = { by: addMonths(t.by, extra), months: extra }; break; }
  }
  const then = Math.floor(c.finish / 1000) * 1000;
  return {
    sip: more === null ? null : upTo100(more), later,
    smaller: then > 0 ? { then, today: Math.floor(inTodaysMoney(then, t.by, now, p) / 1000) * 1000 } : null,
  };
}

// ── the mix as the date nears ───────────────────────────────────────────────

export interface Glide { years: number; now: Mix; next: { on: string; yearsLeft: number; mix: Mix } | null }
/** A change this close counts as made: a goal exactly five years away is under five years tomorrow. */
const SOON_DAYS = 31;

/** The mix planned for the time left, and the day it next changes. `years` is the horizon that mix is for. */
export function glide(t: Track, kind: GoalKind, now: string, p: Planner): Glide {
  const left = monthsBetween(now, t.by);
  let years = left / 12, mixNow = p.mix(years, t.risk, kind);
  for (let m = Math.floor(left); m > 0; m--) {
    const after = (m - 0.5) / 12, mix = p.mix(after, t.risk, kind), on = addMonths(t.by, -m);
    if (mix.equity === mixNow.equity) continue;
    if (daysBetween(now, on) > SOON_DAYS) return { years, now: mixNow, next: { on, yearsLeft: m / 12, mix } };
    years = after;
    mixNow = mix;
  }
  return { years, now: mixNow, next: null };
}

// ── what they own ───────────────────────────────────────────────────────────

const fundKey = (code: number | string, regular: boolean): string => `fund:${code}${regular ? '-R' : ''}`;
/** A regular plan has a key of its own: someone can hold both plans of a fund, for different goals. */
export const holdingKey = (h: Holding): string => (h.kind === 'stock' ? `stock:${h.symbol}` : fundKey(h.code, h.plan === 'regular'));
/** A goal's keys as the list stands now: when a holding is put right from direct to regular, or back, the goal keeps it. */
export function currentKeys(keys: string[], s: HoldingsState | null): string[] {
  const have = new Set((s?.holdings ?? []).map(holdingKey));
  return [...new Set(keys.map(k => {
    const code = /^fund:(\d+)(-R)?$/.exec(k);
    if (!code || have.has(k)) return k;
    const twin = fundKey(code[1], !code[2]);
    return have.has(twin) ? twin : k;
  }))];
}
/** Practice shares are virtual money, so they can't pay for a real goal. */
export const isReal = (h: Holding): boolean => h.kind !== 'stock' || h.from !== 'paper';
export const realHoldings = (s: HoldingsState | null): Holding[] => s?.holdings.filter(isReal) ?? [];

/** The goal a holding belongs to, if any. */
export const ownerOf = (goals: Goal[], key: string): Goal | null => goals.find(g => g.track?.holds.includes(key)) ?? null;

/** Gives these holdings to one goal; any that belonged to another move. */
export function claim(s: GoalsState, id: number, keys: string[]): GoalsState {
  return { ...s, goals: s.goals.map(g => (!g.track ? g : { ...g, track: { ...g.track, holds: g.id === id ? [...new Set(keys)] : g.track.holds.filter(k => !keys.includes(k)) } })) };
}

export interface Held { value: number; invested: number; missing: string[]; mix: Mix | null }

/** What the chosen real holdings are worth, what they cost, and their mix. `missing` have no price today. */
export function held(s: HoldingsState | null, rows: Row[], keys: string[]): Held {
  const wanted = currentKeys(keys, s);
  const ids = new Set(realHoldings(s).filter(h => wanted.includes(holdingKey(h))).map(h => h.id));
  const mine = rows.filter(r => ids.has(r.id));
  const priced = mine.filter(r => r.value !== null);
  const value = priced.reduce((a, r) => a + (r.value ?? 0), 0);
  const part = (k: keyof Mix) => priced.reduce((a, r) => a + (r.value ?? 0) * r.split[k], 0) / value;
  return {
    value, invested: priced.reduce((a, r) => a + r.invested, 0), missing: mine.filter(r => r.value === null).map(r => r.label),
    mix: value > 0 ? { equity: part('equity'), debt: part('debt'), gold: part('gold') } : null,
  };
}

// ── in words ────────────────────────────────────────────────────────────────

type Money = (v: number) => string;

/** The answer in one sentence. */
export function headline(c: Course, t: Track, money: Money): string {
  const gap = money(Math.abs(c.gap));
  if (c.state === 'past') return c.value >= t.cost ? `You got there: ${money(c.value)} for a goal of ${money(t.cost)}.` : `The date has passed with ${money(c.value)} of the ${money(t.cost)}.`;
  if (c.state === 'early') return 'Too early to tell.';
  if (c.state === 'behind') return `Behind the plan by about ${gap}.`;
  if (c.state === 'ahead') return `Ahead of the plan by about ${gap}.`;
  return Math.abs(c.gap) < c.normal * 0.005 ? 'On course, right on the plan’s path.' : `On course, about ${gap} ${c.gap < 0 ? 'under' : 'over'} the plan’s path.`;
}

/** A few words for a list. */
export const SHORT: Record<CourseState, string> = { early: 'Too early to tell', behind: 'Behind the plan', on: 'On course', ahead: 'Ahead of the plan', past: 'The date has passed' };

/** The same for one goal, or null when it isn't followed. */
export function inShort(g: Goal, now: string, p: Planner): string | null {
  if (!g.track) return null;
  const c = course(g.track, g.kind, now, p);
  return c ? SHORT[c.state] : now >= g.track.by ? SHORT.past : 'No update yet';
}

/** How far to trust the answer. */
export function sureness(c: Course): string {
  if (c.steady) return 'Fairly sure: the plan now keeps this money out of shares, so its value moves little.';
  if (c.years < 1) return 'Not very sure yet: in the first year, ordinary ups and downs in shares can be bigger than this gap.';
  if (c.years < 3) return 'A fair sign, not a certain one: one good or bad year in shares can still turn it around.';
  return 'A good sign of where you stand, though the years left can still go either way.';
}

/** Why it differs from the plan: what was put in and what the market did, kept apart. */
export function reasons(c: Course, t: Track, money: Money, about: Money = money): { put: string; market: string } {
  const diff = c.put - c.plannedPut, worth = about(Math.abs(c.fromPut));
  const put = Math.abs(diff) <= Math.max(t.sip * 0.5, 1) ? `You put in ${money(c.put)}, about as planned.`
    : `You put in ${money(c.put)}, ${money(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than planned. With growth, that puts you about ${worth} ${diff < 0 ? 'under' : 'over'} the path.`;
  const m = about(Math.abs(c.fromMarket));
  const market = Math.abs(c.fromMarket) <= c.value * 0.005 ? 'Returns were about what the plan assumed.'
    : c.fromMarket < 0 ? `Returns were lower than the planning rate, which puts you about ${m} under the path. That is the market, not a mistake of yours.`
      : `Returns were higher than the planning rate, which puts you about ${m} over the path. Good years can be followed by weaker ones.`;
  return { put, market };
}

/** Days since the figures were last brought up to date, when that is long enough to mention. */
export function staleFor(t: Track, now: string): number | null {
  if (now >= t.by) return null;
  const days = daysBetween(latest(t)?.on ?? t.from, now);
  return days > STALE_DAYS ? days : null;
}
