// All of someone's money in one picture, each rupee once: the list of What I own, what their goals hold and what they have to invest.
// Goals and the list can hold the same rupees. What somebody has told us about that is with the goals (`holds`, `away`, `looseIn`);
// what they haven't is counted as the same money, so that the total is never more than there is, and the page asks.
// The planner's mix comes in as an argument. Pure, tested in lib/whole.test.ts.
import { currentKeys, holdingKey, holdsOf, isReal, latest, monthsBetween, plannedPut, setAside } from './goalBook.ts';
import type { Away, Goal, GoalsState, Mix, Risk } from './goals';
import type { HoldingsState } from './holdings';
import type { Row } from './worth';

export type MixFor = typeof import('./goals').mix;
/** The cash in the list, as a goal can claim it. */
export const CASH_KEY = 'cash:LIST';
/** The next number in the list, for an answer about the list as it is now. */
export const listFrom = (s: HoldingsState | null): number => s?.nextId ?? 1;

export interface Parts { equity: number; debt: number; gold: number; cash: number }
const none = (): Parts => ({ equity: 0, debt: 0, gold: 0, cash: 0 });
const sumOf = (p: Parts) => p.equity + p.debt + p.gold + p.cash;

/** Why a goal is asked about. `same`: it and the list may hold the same rupees. `since`: something was added to the list after they said it was
 *  other money. `rest`: its last figure is well above what it has in the list. */
export type Ask = 'same' | 'since' | 'rest';
export interface Place {
  goal: Goal;
  value: number;   // inList + maybe + away: what the goal has
  inList: number;  // today's worth of what they said is this goal's
  maybe: number;   // counted as money in the list until they say
  away: number;    // somewhere else
  linked: boolean; // something in the list is this goal's
  missing: string[]; // of that, what has no price
  ask: Ask | null;
}
export interface Whole {
  total: number;    // list + away = goals + free
  least: boolean;   // something is still to be said, so there may be more
  list: number;     // real holdings with a price, and real cash
  away: number;     // what isn't in the list: of goals, and to invest
  goals: number;    // what the places have together
  free: number;     // in no goal, in the list or not
  places: Place[];
  owners: ReadonlyMap<string, number>; // what in the list is whose: a holding's key and a goal's number
  /** What they have to invest, in no goal: how much of it isn't counted in the list. */
  invest: { rupees: number; away: number; ask: boolean };
  parts: Parts;     // adds up to total
  awayParts: Parts; // adds up to away
  companies: number; // single companies among it
  cash: number;     // cash in the list that no goal has
}

/** A goal's last figure this far above what it has in the list is more than a fall: some of it is somewhere else. */
const MORE = 1.25, WORTH_ASKING = 1_000;

/** What of a goal's money isn't in the list counts as: an emergency fund as cash, a followed goal by its last update when that says, and the
 *  others the way their plan splits it, as the sums on the goal take it. */
function awayMix(g: Goal, risk: Risk, day: string, mix: MixFor): (v: number) => Parts {
  if (g.kind === 'emergency') return v => ({ ...none(), cash: v });
  const last = g.track && latest(g.track);
  const m = last && last.shares !== undefined && last.value > 0 && !g.track!.holds.length ? { equity: last.shares / last.value, debt: 1 - last.shares / last.value, gold: 0 } : planOf(g, risk, day, mix);
  return v => ({ equity: v * m.equity, debt: v * m.debt, gold: v * m.gold, cash: 0 });
}

/** The mix a goal's plan has today. */
export function planOf(g: Goal, risk: Risk, day: string, mix: MixFor): Mix {
  // Half a month early, as the planner itself reads a goal that is on the edge of a step.
  const years = g.track ? monthsBetween(day, g.track.by) / 12 : g.years;
  return mix(Math.max(0, years - 0.5 / 12), g.track?.risk ?? risk, g.kind);
}

export interface Given {
  goals: Goal[]; list: HoldingsState | null; rows: Row[];
  /** What is in no goal, when that is known (now() in lib/money.ts), and whether it is in the list. */ rest: number | null; looseIn?: GoalsState['looseIn'];
  /** Another question about their amounts is open. */ unsure?: boolean;
  risk: Risk; day: string; mix: MixFor;
}

export function wholeOf(o: Given): Whole {
  const real = new Map((o.list?.holdings ?? []).filter(isReal).map(h => [h.id, h]));
  const rows = o.rows.filter(r => real.has(r.id)), cash = o.list && !o.list.cashFrom ? o.list.cash : 0;
  const parts = none(), awayParts = none();
  const count = (to: Parts, p: Parts) => { to.equity += p.equity; to.debt += p.debt; to.gold += p.gold; to.cash += p.cash; };
  let companies = 0;
  for (const r of rows) {
    const v = r.value ?? 0;
    count(parts, { equity: v * r.split.equity, debt: v * r.split.debt, gold: v * r.split.gold, cash: 0 });
    if (r.kind === 'stock') companies += v;
  }
  parts.cash += cash;
  const list = rows.reduce((a, r) => a + (r.value ?? 0), 0) + cash;

  // Every holding goes to the one goal that has it, and what nobody has is left for what hasn't been said. The cash in the list is number 0.
  const owner = new Map<string, number>();
  for (const g of o.goals) for (const k of currentKeys(holdsOf(g), o.list, o.goals.filter(x => x.id !== g.id))) if (!owner.has(k)) owner.set(k, g.id);
  const mine = new Map<number, { value: number; missing: string[]; n: number }>();
  const pool: { from: number; left: number }[] = [];
  const give = (key: string, from: number, value: number | null, label: string) => {
    const id = owner.get(key);
    if (id === undefined) { if (value) pool.push({ from, left: value }); return; }
    const m = mine.get(id) ?? { value: 0, missing: [], n: 0 };
    mine.set(id, { value: m.value + (value ?? 0), missing: value === null ? [...m.missing, label] : m.missing, n: m.n + 1 });
  };
  for (const r of rows) give(holdingKey(real.get(r.id)!), r.id, r.value, r.label);
  if (cash > 0) give(CASH_KEY, 0, cash, 'Cash');
  const freeCash = cash > 0 && !owner.has(CASH_KEY) ? cash : 0;
  /** As much of `want` as the free part of the list could be, of what was added from `from` on. */
  const take = (want: number, from: number): number => {
    let got = 0;
    for (const p of pool) if (p.from >= from && got < want) { const v = Math.min(p.left, want - got); p.left -= v; got += v; }
    return got;
  };
  // A list that was emptied and begun again has lower numbers than the answer: then all of it is new.
  const since = (from: number) => (from > listFrom(o.list) ? 0 : from);

  const half = o.goals.map(goal => {
    const m = mine.get(goal.id), has = Math.max(0, setAside(goal)), said: Away | undefined = goal.away;
    if (m) {
      const beside = said && said.rupees !== 'all' ? said.rupees : 0;
      const rest = !said && !m.missing.length && has > m.value * MORE && has - m.value >= WORTH_ASKING;
      return { goal, linked: true, inList: m.value, missing: m.missing, open: beside, from: said ? since(said.from) : 0, ask: rest ? 'rest' as const : null, asks: 'since' as const };
    }
    // What it had in the list is gone from there, so an answer about the rest of it says nothing about all of it.
    const all = said?.rupees === 'all';
    return { goal, linked: false, inList: 0, missing: [], open: has, from: all ? since(said.from) : 0, ask: null, asks: all ? 'since' as const : 'same' as const };
  });
  // Who can only be in the newest part of the list goes first: then as much is counted once as could be the same money.
  const maybe = new Map<number, number>();
  for (const h of [...half].sort((a, b) => b.from - a.from)) maybe.set(h.goal.id, take(h.open, h.from));
  const places = half.map(({ open, asks, ask, goal, linked, inList, missing }): Place => {
    const m = maybe.get(goal.id)!, away = open - m;
    if (away > 0) count(awayParts, awayMix(goal, o.risk, o.day, o.mix)(away));
    return { goal, linked, inList, missing, maybe: m, away, value: inList + open, ask: m > 0 ? asks : ask };
  });

  const rupees = Math.max(0, o.rest ?? 0), inIt = take(rupees, typeof o.looseIn === 'number' ? since(o.looseIn) : 0);
  const invest = { rupees, away: rupees - inIt, ask: inIt > 0 && o.looseIn !== 'list' };
  awayParts.cash += invest.away;
  count(parts, awayParts);
  const away = sumOf(awayParts), goals = places.reduce((a, p) => a + p.value, 0), total = list + away;
  return { total, list, away, goals, free: Math.max(0, total - goals), places, owners: owner, invest, parts, awayParts, companies, cash: freeCash, least: !!o.unsure || invest.ask || places.some(p => p.ask) };
}

// ── the goals, by the same figures ──────────────────────────────────────────

/** What a goal has in the list is known to the rupee every day, so the goal goes by that and not by the day something was last typed.
 *  Nothing here is for saving. The payments since the last update are taken as made: nobody has said otherwise. */
export function asOfToday(p: Place, day: string): Goal {
  const g = p.goal, t = g.track;
  if (!p.linked || p.missing.length || p.ask === 'rest') return g;
  const value = Math.round(p.value);
  if (!t) return { ...g, saved: value };
  if (day >= t.by || day < t.from) return g;
  const last = latest(t), put = last ? last.put + plannedPut(t, day) - plannedPut(t, last.on) : plannedPut(t, day);
  return { ...g, track: { ...t, updates: [...t.updates.filter(u => u.on < day), { on: day, value, put }] } };
}
