// node --test lib/money.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyState, futureCost, KINDS, MONEY_RULES, parse, PLANNER, updateGoal, type Goal, type GoalsState, type Risk } from './goals.ts';
import { addMonths, inTodaysMoney, monthsBetween, setAside, start } from './goalTrack.ts';
import { asToday, fixes, LEAST_LEFT, month, needOf, now, placed, settle, shareOut, unpromised, unsettle, type Fix, type Rules } from './money.ts';

const R: Rules = { ...MONEY_RULES, setAside, monthsBetween, inTodaysMoney };
const DAY = '2027-01-01';
const goal = (g: Partial<Goal> & { id: number }): Goal => ({ kind: 'house', name: '', target: 1_000_000, years: 7, saved: 0, split: 2, ...g });

// The same cases every time.
function dice(seed: number) {
  const next = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  return { next, to: (n: number) => Math.floor(next() * n), one: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] };
}
type Dice = ReturnType<typeof dice>;
const RISKS: Risk[] = ['conservative', 'moderate', 'aggressive'];
function someGoals(d: Dice): Goal[] {
  return Array.from({ length: d.to(7) }, (_, i) => {
    const g = goal({ id: i + 1, kind: d.one(KINDS).id, target: 1 + d.to(10 ** (4 + d.to(4))), years: 1 + d.to(30), saved: d.to(3) ? d.to(10 ** (3 + d.to(4))) : 0 });
    if (d.to(3)) return g;
    const from = addMonths(DAY, -d.to(40)), by = addMonths(from, 12 * g.years), value = d.to(2_000_000);
    const track = start(g, { from, by, cost: futureCost(g.target, g.years), lump: g.saved, risk: d.one(RISKS) }, PLANNER);
    return { ...g, track: { ...track, updates: d.to(2) ? [{ on: DAY, value, put: d.to(1_000_000) }] : [] } };
  });
}

test('a month: the parts add up to the amount, and what goals get and lack to what they ask for', () => {
  const d = dice(86);
  for (let i = 0; i < 4_000; i++) {
    const goals = someGoals(d), risk = d.one(RISKS), budget = d.to(8) ? d.to(10 ** (2 + d.to(5))) : null, m = month(goals, budget, risk, DAY, R);
    assert.equal(m.parts.length, goals.length);
    assert.equal(new Set(m.parts.map(p => p.goal.id)).size, goals.length); // nobody twice
    assert.equal(m.asked, goals.reduce((a, g) => a + needOf(g, risk, DAY, R), 0));
    assert.equal(m.given + m.short, m.asked);
    assert.ok(m.parts.every(p => p.gets >= 0 && p.gets <= p.need) && m.left >= 0 && m.short >= 0);
    if (budget === null) { assert.equal(m.short, 0); assert.equal(unpromised(m), null); continue; }
    assert.equal(m.given + m.left, budget);
    assert.ok(m.left === 0 || m.short === 0, 'something left while a goal goes short');
    const free = unpromised(m)!;
    assert.ok(free >= m.left && free <= budget);
  }
});

/** What a goal asks for once it is changed as offered. */
const after = (f: Fix, risk: Risk, how: 'years' | 'aim') => needOf({ ...asToday(f.goal, DAY, R), ...(how === 'years' ? { years: f.years! } : { target: f.aim! }) }, f.goal.track?.risk ?? risk, DAY, R);
function sound(f: Fix) {
  const at = asToday(f.goal, DAY, R);
  assert.ok(f.room >= 0 && f.room < f.need && f.room % 100 === 0);
  assert.ok(f.years !== null || f.aim !== null);
  if (f.years !== null) assert.ok(f.years > at.years);
  if (f.aim !== null) assert.ok(f.aim > 0 && f.aim < at.target && f.goal.kind !== 'emergency');
}

test('whichever single change is offered, everything then fits', () => {
  const d = dice(7);
  let offered = 0;
  for (let i = 0; i < 2_000; i++) {
    const goals = someGoals(d), risk = d.one(RISKS), asked = month(goals, null, risk, DAY, R).asked, budget = Math.floor(asked * d.next()), m = month(goals, budget, risk, DAY, R);
    for (const f of fixes(m, risk, DAY, R)) {
      offered++;
      sound(f);
      if (f.aim !== null) assert.ok(f.aim >= asToday(f.goal, DAY, R).target * LEAST_LEFT);
      for (const how of ['years', 'aim'] as const) if (f[how] !== null) assert.ok(m.asked - f.need + after(f, risk, how) <= budget, `${how} ${JSON.stringify(f)}`);
    }
  }
  assert.ok(offered > 1_000, `${offered} offered`);
});

test('shared out, all of it fits and the emergency fund keeps at least half of what it can use', () => {
  const d = dice(99);
  let offered = 0;
  for (let i = 0; i < 2_000; i++) {
    const goals = someGoals(d), risk = d.one(RISKS), asked = month(goals, null, risk, DAY, R).asked, budget = Math.floor(asked * d.next()), m = month(goals, budget, risk, DAY, R);
    const fs = shareOut(m, risk, DAY, R), now = new Map(m.parts.map(p => [p.goal.id, p.need]));
    if (!fs.length) continue;
    offered++;
    for (const f of fs) { sound(f); now.set(f.goal.id, after(f, risk, f.aim === null ? 'years' : 'aim')); }
    assert.ok([...now.values()].reduce((a, v) => a + v, 0) <= budget, JSON.stringify(fs));
    const safe = fs.filter(f => f.goal.kind === 'emergency'), ids = new Set(safe.map(f => f.goal.id));
    if (safe.length) assert.ok(m.parts.reduce((a, p) => a + (ids.has(p.goal.id) ? safe.find(f => f.goal.id === p.goal.id)!.room : p.goal.kind === 'emergency' ? p.need : 0), 0) >= budget / 2 - 100 * goals.length);
  }
  assert.ok(offered > 300, `${offered} offered`);
});

test('what they have: the parts add up, and money is never counted twice', () => {
  const d = dice(21);
  for (let i = 0; i < 20_000; i++) {
    const goals = someGoals(d), capital = d.to(4) ? 1 + d.to(3_000_000) : null, was = d.to(3) ? capital : d.to(4) ? d.to(3_000_000) : null;
    const loose = d.to(3) ? { of: was, rest: d.to(3) ? d.to(3_000_000) : was ?? 0 } : undefined, n = now(goals, capital, loose, R);
    assert.equal(n.safety + n.goals, goals.reduce((a, g) => a + setAside(g), 0));
    assert.equal(n.total, n.safety + n.goals + (n.rest ?? 0));
    assert.ok(n.safety >= 0 && n.goals >= 0 && (n.rest ?? 0) >= 0);
    if (!n.ask) continue;
    assert.equal(n.rest, null);
    for (const a of n.ask.answers) {
      const then = now(goals, capital, settle({ ...emptyState(), goals }, capital, a.rest).loose, R);
      assert.equal(then.ask, null, 'asked again');
      assert.equal(then.rest, a.rest);
      // The same money is counted once: as much as the larger of the two, never their sum.
      if (a.id === 'same') assert.equal(then.goals + then.rest!, Math.max(capital!, n.goals));
      if (a.id === 'apart') assert.equal(then.goals + then.rest!, capital! + n.goals);
    }
  }
});

test('the profile’s amount and the goals’ savings: asked once, and not when nothing can be counted twice', () => {
  const goals = [goal({ id: 1, kind: 'emergency', saved: 90_000 }), goal({ id: 2, saved: 300_000 })];
  assert.deepEqual(now(goals, 100_000, undefined, R), { safety: 90_000, goals: 300_000, rest: null, total: 390_000, ask: { profile: 100_000, answers: [{ id: 'same', rest: 0 }, { id: 'apart', rest: 100_000 }] } });
  assert.equal(now(goals, 400_000, undefined, R).ask!.answers[0].rest, 100_000); // the goals hold part of it
  // An emergency fund is never the profile's amount: that question leaves it out.
  assert.equal(now(goals.slice(0, 1), 100_000, undefined, R).rest, 100_000);
  assert.equal(now(goals, null, undefined, R).rest, null);
  // Other money stays other money when the amount changes; "the same" is asked again.
  assert.equal(now(goals, 250_000, { of: 100_000, rest: 100_000 }, R).rest, 250_000);
  assert.ok(now(goals, 250_000, { of: 100_000, rest: 0 }, R).ask);
  // Said here before there was a profile, and now the profile says something else.
  assert.deepEqual(now([], 80_000, { of: null, rest: 50_000 }, R).ask!.answers, [{ id: 'apart', rest: 80_000 }, { id: 'before', rest: 50_000 }]);
});

test('a one-time plan saved as a goal moves money and doesn’t make any', () => {
  const s: GoalsState = emptyState(), before = now([], 100_000, undefined, R);
  const goals = [goal({ id: 1, kind: 'wealth', saved: 60_000 })], after = placed({ ...s, goals }, before, 100_000, 60_000);
  const n = now(goals, 100_000, after.loose, R);
  assert.deepEqual([n.goals, n.rest, n.total], [60_000, 40_000, 100_000]);
  // More than they said they had: nothing goes below zero.
  assert.equal(placed(s, before, 100_000, 150_000).loose!.rest, 0);
  // While we don't know whether it is the same money, saving doesn't decide it.
  const open = now(goals, 100_000, undefined, R);
  assert.equal(placed({ ...s, goals }, open, 100_000, 10_000).loose, undefined);
  assert.equal(unsettle(after).loose, undefined);
});

test('₹5,000 a month promised twice', () => {
  const house = goal({ id: 1, target: 500_000, years: 7 }), plan = goal({ id: 2, kind: 'wealth', target: 500_000, years: 7 });
  const need = needOf(house, 'moderate', DAY, R), m = month([house, plan], need, 'moderate', DAY, R);
  assert.deepEqual([m.asked, m.given, m.short, m.left], [2 * need, need, need, 0]);
  assert.equal(unpromised(m), 0);
  assert.equal(unpromised(m, 2), 0);
  assert.equal(unpromised(month([house], need, 'moderate', DAY, R), 1), need);
  assert.deepEqual(fixes(m, 'moderate', DAY, R), []); // one would have to get nothing at all
  const halves = shareOut(m, 'moderate', DAY, R);
  assert.equal(halves.length, 2);
  assert.ok(halves.every(f => f.aim! > 200_000 && f.aim! <= 255_000), JSON.stringify(halves.map(f => f.aim)));
  const more = fixes(month([house, plan], Math.ceil(need * 1.6), 'moderate', DAY, R), 'moderate', DAY, R);
  assert.equal(more.length, 2);
  assert.ok(more.every(f => f.years! > 7 && f.aim! < 500_000));
});

test('a followed goal counts its own plan, and what is in it today', () => {
  const g = goal({ id: 1, target: 1_000_000, years: 5, saved: 100_000 }), from = '2025-01-01', by = '2030-01-01';
  const t = { ...start(g, { from, by, cost: futureCost(g.target, 5), lump: 100_000, risk: 'moderate' }, PLANNER), updates: [{ on: '2026-12-01', value: 350_000, put: 340_000 }] };
  const followed = { ...g, track: t };
  assert.equal(needOf(followed, 'aggressive', DAY, R), t.sip);
  assert.equal(needOf(followed, 'aggressive', by, R), 0);
  const today = asToday(followed, DAY, R);
  assert.deepEqual([today.saved, Math.round(today.years * 12), today.track], [350_000, 36, undefined]);
  assert.equal(now([followed], null, undefined, R).goals, 350_000);
});

test('goals saved before load unchanged, and a damaged answer is left out', () => {
  const old = { version: 1, goals: [goal({ id: 3, saved: 5_000 })], nextId: 4, monthlyBudget: 5_000, toldBad: true };
  assert.deepEqual(parse(JSON.stringify(old)), old);
  const kept = { ...old, loose: { of: null, rest: 7_000 } } as GoalsState;
  assert.deepEqual(parse(JSON.stringify(kept)), kept);
  assert.deepEqual(updateGoal(kept, 3, { saved: 6_000 }).loose, kept.loose);
  for (const loose of [5, null, {}, { of: 1, rest: -1 }, { of: 'x', rest: 1 }, { rest: 3 }]) assert.deepEqual(parse(JSON.stringify({ ...old, loose })), old);
});
