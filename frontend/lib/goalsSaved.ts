// Goals as this browser saves them: reading, adding, changing and taking away. Many pages ask whether there is a goal, and need no more than this.
// What a goal will cost and how to reach it is in lib/goals.ts, which passes all of this on. Pure, tested in lib/goals.test.ts.

export type GoalKind = 'emergency' | 'house' | 'education' | 'car' | 'retirement' | 'wealth' | 'other';
export type Risk = 'conservative' | 'moderate' | 'aggressive';

export interface Goal {
  id: number;
  kind: GoalKind;
  name: string;
  target: number;  // in today's rupees
  years: number;   // until the money is needed
  saved: number;   // already set aside for it
  split?: 2;       // how its money is split: 2 is splitMoney() in lib/invest.ts (decision 68). Absent in goals saved before, which keep the older split
  track?: Track;   // set once it is being followed (lib/goalTrack.ts); absent in goals saved before that
  holds?: string[]; // what they own that is this goal's, while it isn't followed; after that it is in the track
  away?: Away;     // what of it isn't in the list of What I own (lib/whole.ts). Absent until they say
}

/** Money of a goal that is somewhere else than in the list: so many rupees beside what the goal has there, or all of it. `from` is the list's
 *  next number when they said so: something added since may have been bought with it, and then we ask again. */
export interface Away { rupees: number | 'all'; from: number }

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

export interface GoalsState {
  version: 1; goals: Goal[]; nextId: number; monthlyBudget: number | null;
  /** They know the bad case comes from past stretches: their goals began with it, or they closed the note about the change.
   *  Absent in goals saved while it was 2 points a year for everything. */
  toldBad?: boolean;
  /** What they said is in no goal, and what the profile's amount was then (lib/money.ts). Absent until they say. */
  loose?: { of: number | null; rest: number };
  /** Whether that is in the list of What I own too, or other money: then the list's next number when they said so. Absent until they say. */
  looseIn?: 'list' | number;
}

export const KINDS: { id: GoalKind; label: string; years: number; target: number }[] = [
  { id: 'emergency', label: 'Emergency fund', years: 1, target: 300_000 },
  { id: 'house', label: 'Home down payment', years: 7, target: 2_000_000 },
  { id: 'education', label: "Child's education", years: 12, target: 2_500_000 },
  { id: 'car', label: 'Car', years: 4, target: 800_000 },
  { id: 'retirement', label: 'Retirement', years: 25, target: 15_000_000 }, // ~25 years of ₹50,000 a month
  { id: 'wealth', label: 'Grow wealth', years: 10, target: 1_000_000 },
  { id: 'other', label: 'Something else', years: 5, target: 500_000 },
];

export const MAX_GOALS = 10;
const RISK_IDS: readonly string[] = ['conservative', 'moderate', 'aggressive'] satisfies Risk[];

export function emptyState(): GoalsState {
  return { version: 1, goals: [], nextId: 1, monthlyBudget: null, toldBad: true };
}

export function addGoal(s: GoalsState, kind: GoalKind): GoalsState {
  if (s.goals.length >= MAX_GOALS) return s;
  const k = KINDS.find(x => x.id === kind) ?? KINDS[KINDS.length - 1];
  const goal: Goal = { id: s.nextId, kind: k.id, name: k.label, target: k.target, years: k.years, saved: 0, split: 2 };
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
        return clean({ id: g.id, kind: g.kind, name: g.name ?? '', target: +g.target, years: +g.years, saved: +g.saved, ...(g.split === 2 && { split: 2 as const }), ...(track ? { track } : isHolds(g.holds) && { holds: keysOf(g.holds) }), ...(isAway(g.away) && { away: { rupees: g.away.rupees, from: g.away.from } }) });
      });
    // One holding belongs to one goal: the first that claims it.
    const taken = new Set<string>();
    for (const g of goals) {
      const keys = (g.track?.holds ?? g.holds ?? []).filter(k => !taken.has(k));
      keys.forEach(k => taken.add(k));
      if (g.track) g.track.holds = keys; else if (keys.length) g.holds = keys; else delete g.holds;
    }
    const nextId = Math.max(Number.isInteger(v.nextId) ? v.nextId : 1, ...goals.map(g => g.id + 1));
    const budget = Number.isFinite(v.monthlyBudget) && v.monthlyBudget > 0 ? v.monthlyBudget : null;
    return { version: 1, goals, nextId, monthlyBudget: budget, ...(v.toldBad === true && { toldBad: true }), ...(isLoose(v.loose) && { loose: { of: v.loose.of, rest: v.loose.rest } }), ...((v.looseIn === 'list' || isId(v.looseIn)) && { looseIn: v.looseIn }) };
  } catch {
    return null;
  }
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const isRupees = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e13;

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isAway = (v: unknown): v is Away => !!v && typeof v === 'object' && ((v as Away).rupees === 'all' || isRupees((v as Away).rupees)) && isId((v as Away).from);
const isHolds = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0;
/** "fund:119551", "stock:TCS", "etf:NIFTYBEES", and "cash:LIST" for the cash in the list. */
const keysOf = (v: unknown[]): string[] => [...new Set(v.filter((k): k is string => typeof k === 'string' && /^(stock|fund|etf|cash):[A-Z0-9&_-]{1,20}$/.test(k)))];

const isLoose = (v: GoalsState['loose']) => !!v && typeof v === 'object' && isRupees(v.rest) && (v.of === null || isRupees(v.of));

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
  const holds = keysOf(Array.isArray(t.holds) ? t.holds : []);
  return {
    began: isDay(t.began) && t.began <= t.from ? t.began : t.from, from: t.from, by: t.by, cost: t.cost, lump: t.lump, put: t.put, sip: t.sip, risk: t.risk,
    seen: { target: seen.target, years: seen.years, saved: seen.saved }, updates: tidyUpdates(updates), holds,
    ...(isDay(t.looked) && { looked: t.looked }),
  };
}

export const goalName = (g: Goal): string => g.name.trim() || (KINDS.find(k => k.id === g.kind)?.label ?? 'Goal');
