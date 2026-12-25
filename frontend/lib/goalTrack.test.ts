// node --test lib/goalTrack.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { HoldingsState, Row } from './checkup.ts';
import {
  addMonths, changedElsewhere, claim, course, currentKeys, enough, fall, glide, headline, held, lastStep, latest, leads, lookDue, monthsBetween, nextLook, options, outlook, ownerOf, path,
  plannedPut, realHoldings, reasons, replan, setAside, sooner, staleFor, start, sureness, timeLeft, today, verdict, willCost,
} from './goalTrack.ts';
import { addGoal, emptyState, futureCost, mixRate, monthlySip, mix, parse, plan, PLANNER as P, startYears, updateGoal, type Goal, type GoalKind, type Track } from './goals.ts';

const close = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const money = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const goal = (kind: GoalKind, target: number, years: number, saved = 0): Goal => ({ id: 1, kind, name: 'A goal', target, years, saved });

/** A two-year goal is all in bonds at 7% a year, so its figures can be worked out by hand. */
const FROM = '2026-01-10';
const twoYears = (lump = 0): Track => start(goal('car', 200_000, 2, lump), { from: FROM, by: '2028-01-10', cost: 224_720, lump, risk: 'moderate' }, P);
const at = (t: Track, on: string, value: number, put: number): Track => ({ ...t, updates: [...t.updates, { on, value, put }] });

test('the money a goal counts as its own', () => {
  assert.equal(setAside(goal('car', 200_000, 2, 30_000)), 30_000);
  const followed = { ...goal('car', 200_000, 2, 30_000), track: twoYears(30_000) };
  assert.equal(setAside(followed), 30_000);
  assert.equal(setAside({ ...followed, track: at(followed.track, '2026-03-10', 48_000, 45_000) }), 48_000);
});

test('days and months', () => {
  assert.equal(today(new Date('2026-12-21T18:30:00Z')), '2026-12-22'); // midnight in India
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-12-15', 2), '2027-02-15');
  assert.equal(addMonths('2026-01-15', -2), '2025-11-15');
  assert.equal(monthsBetween('2026-01-10', '2028-01-10'), 24);
  close(monthsBetween('2026-01-10', '2026-02-24'), 1.5, 0.001); // 14 of February's 28 days
  assert.equal(monthsBetween('2026-01-31', '2026-02-28'), 1);
  assert.equal(monthsBetween('2026-05-01', '2026-01-01'), 0);
});

test('a two-year plan, worked by hand', () => {
  // i = 1.07^(1/12) − 1 = 0.565415%. Σ of 24 payments at the start of each month grows to 25.7721 of them.
  // 2,24,720 / 25.7721 = 8,720 → ₹8,800 a month.
  const t = twoYears();
  assert.equal(t.sip, 8_800);
  const p = path(t, 'car', P);
  assert.equal(p.length, 25);
  close(p[0].normal, 8_800, 0.01);                 // the first payment, on day one
  close(p[24].normal, 8_800 * 25.7721, 2);
  assert.equal(p[24].day, '2028-01-10');
  assert.ok(p.slice(1).every(x => x.low < x.normal)); // 5% a year
  assert.equal(plannedPut(t, '2026-07-10'), 7 * 8_800); // 10 January to 10 July
  assert.equal(plannedPut(t, '2030-01-01'), 24 * 8_800); // never more than the plan has
});

test('following a goal asks for the amount its card shows, and the path reaches the cost', () => {
  const g = goal('house', 2_000_000, 7, 200_000);
  const t = start(g, { from: FROM, by: '2033-01-10', cost: futureCost(2_000_000, 7), lump: 200_000, risk: 'moderate' }, P);
  const end = path(t, 'house', P).at(-1)!;
  assert.equal(t.sip, monthlySip(plan(g, 'moderate').sip));
  assert.ok(end.normal >= t.cost && end.normal < t.cost * 1.005);
  const e = goal('emergency', 300_000, 4);
  assert.equal(start(e, { from: FROM, by: '2030-01-10', cost: futureCost(300_000, 4), lump: 0, risk: 'moderate' }, P).sip, monthlySip(plan(e, 'moderate').sip));
  close(mixRate({ equity: 0, debt: 1, gold: 0 }), 0.07, 1e-9);
});

test('on the path is on course, and the plan then reaches its cost', () => {
  const t0 = twoYears(), p = path(t0, 'car', P)[12];
  const c = course(at(t0, p.day, p.normal, plannedPut(t0, p.day)), 'car', p.day, P)!;
  assert.equal(c.state, 'on');
  for (const v of [c.gap, c.fromPut, c.fromMarket]) close(v, 0, 0.01);
  assert.ok(enough(c, t0));
  assert.equal(headline(c, t0, money), 'On course, right on the plan’s path.');
  assert.equal(options(t0, 'car', c, p.day, P).sip! <= t0.sip, true);
});

test('returns inside the band, or a payment a few days late, are on course', () => {
  const t = twoYears(), p = path(t, 'car', P)[12];
  const put = plannedPut(t, p.day);
  assert.equal(course(at(t, p.day, p.low, put), 'car', p.day, P)!.state, 'on');
  assert.equal(course(at(t, p.day, p.normal - 8_800, put - 8_800), 'car', p.day, P)!.state, 'on');
  assert.equal(course(at(t, p.day, p.normal + 20_000, put), 'car', p.day, P)!.state, 'ahead');
});

test('putting in less and the market doing less are told apart, and add up to the gap', () => {
  const t = twoYears(), day = '2027-01-10', put = plannedPut(t, day); // 13 payments, ₹1,14,400
  const fell = course(at(t, day, put * 0.8, put), 'car', day, P)!;
  assert.equal(fell.state, 'behind');
  close(fell.fromPut, 0, 0.01);
  close(fell.fromMarket, fell.gap, 0.01);
  const why = reasons(fell, t, money);
  assert.match(why.put, /about as planned/);
  assert.match(why.market, /the market, not a mistake of yours/);

  // Half the payments, at exactly the planned return: all of it is what was put in.
  const halfPath = path({ ...t, sip: t.sip / 2 }, 'car', P)[12].normal;
  const half = course(at(t, day, halfPath, put / 2), 'car', day, P)!;
  assert.equal(half.state, 'behind');
  close(half.fromMarket, 0, 0.01);
  close(half.fromPut, half.gap, 0.01);
  assert.match(reasons(half, t, money).put, /₹57,200 less than planned/);
  assert.equal(reasons(half, t, money).market, 'Returns were about what the plan assumed.');

  const both = course(at(at(t, '2026-06-20', 30_000, 35_000), day, 60_000, 80_000), 'car', day, P)!;
  close(both.fromPut + both.fromMarket, both.gap, 0.01);
  assert.ok(both.fromPut < 0 && both.fromMarket < 0);
});

test('nothing put in at all', () => {
  const t = twoYears(), day = '2026-07-10';
  const c = course(at(t, day, 0, 0), 'car', day, P)!;
  assert.equal(c.state, 'behind');
  close(c.fromPut, c.gap, 0.01);
  close(c.fromMarket, 0, 0.01);
  assert.ok(c.finish > 0 && !enough(c, t)); // the payments still to come
  assert.match(reasons(c, t, money).put, /^You put in ₹0, ₹61,600 less than planned/);
});

test('a lump sum that is already enough needs nothing a month', () => {
  const t = twoYears(200_000); // 2,00,000 × 1.07² = 2,28,980, above 2,24,720
  assert.equal(t.sip, 0);
  const c = course(at(t, '2027-01-10', 214_000, 200_000), 'car', '2027-01-10', P)!;
  close(c.normal, 214_000, 0.01);
  assert.equal(c.state, 'on');
  close(c.finish, 228_980, 1);
  assert.ok(enough(c, t));
  // Taking half out shows as putting in less, not as a fall.
  const out = course(at(at(t, '2026-06-10', 205_000, 200_000), '2027-01-10', 110_000, 100_000), 'car', '2027-01-10', P)!;
  assert.ok(out.fromPut < -100_000 && Math.abs(out.fromMarket) < 5_000);
});

test('a few days of history is too early to tell', () => {
  const t = twoYears();
  assert.equal(course(t, 'car', '2026-01-15', P), null);
  const c = course(at(t, '2026-01-15', 8_100, 8_800), 'car', '2026-01-15', P)!;
  assert.equal(c.state, 'early');
  assert.equal(headline(c, t, money), 'Too early to tell.');
  assert.equal(course(at(t, '2026-03-11', 1_000, 8_800), 'car', '2026-03-11', P)!.state, 'behind'); // day 60
});

test('a goal past its date says what there was, and only the date or the target can still change', () => {
  const t = at(twoYears(), '2027-12-20', 190_000, 200_000);
  const c = course(t, 'car', '2028-02-01', P)!;
  assert.equal(c.state, 'past');
  assert.equal(headline(c, t, money), 'The date has passed with ₹1,90,000 of the ₹2,24,720.');
  assert.equal(staleFor(t, '2028-06-01'), null);
  assert.deepEqual(glide(t, 'car', '2028-02-01', P).next, null);
  const late = options(t, 'car', c, '2028-02-01', P);
  assert.equal(late.sip, null);
  assert.deepEqual(late.smaller, { then: 190_000, today: 190_000, less: 34_720 });
  assert.ok(late.later!.by > '2028-02-01');
  const after = at(twoYears(), '2028-03-01', 230_000, 211_200);
  const done = course(after, 'car', '2028-03-01', P)!;
  assert.equal(done.monthsLeft, 0);
  assert.equal(headline(done, after, money), 'You got there: ₹2,30,000 for a goal of ₹2,24,720.');
  const short = course(at(twoYears(), '2028-01-10', 190_000, 200_000), 'car', '2028-01-10', P)!;
  const o = options(after, 'car', short, '2028-01-10', P);
  assert.equal(o.sip, null);
  assert.ok(o.later && o.later.months < 12);
  assert.equal(o.smaller?.then, 190_000);
});

test('each option closes the gap on its own', () => {
  const t = at(twoYears(), '2027-01-10', 80_000, 85_000);
  const c = course(t, 'car', '2027-01-10', P)!;
  const o = options(t, 'car', c, '2027-01-10', P);
  // 80,000 × 1.07 = 85,600, so 1,39,120 from 11 payments (Feb to Dec) at 7%: 1,39,120 / 11.3803 = 12,225 → 12,300.
  assert.equal(o.sip, 12_300);
  assert.equal(o.later!.by, addMonths(t.by, o.later!.months));
  // One month less would not be enough.
  const reach = (months: number) => {
    const longer = { ...t, by: addMonths(t.by, months), cost: t.cost * 1.06 ** (months / 12) };
    return course(longer, 'car', '2027-01-10', P)!.finish - longer.cost;
  };
  assert.ok(reach(o.later!.months) >= 0 && reach(o.later!.months - 1) < 0);
  assert.ok(o.smaller!.then <= c.finish && o.smaller!.then > c.finish - 1_000);
  close(o.smaller!.today, o.smaller!.then / 1.06, 1_000);
  // Nothing coming in, and prices rising as fast as the money grows: waiting doesn't help.
  assert.equal(options({ ...t, sip: 0 }, 'emergency', { ...c, value: 1_000 }, '2027-01-10', P).later, null);
});

test('money moves out of shares at the planner’s own steps', () => {
  const t = start(goal('house', 2_000_000, 7), { from: FROM, by: '2033-01-10', cost: 3_000_000, lump: 0, risk: 'moderate' }, P);
  const a = glide(t, 'house', '2026-06-01', P);
  assert.equal(a.now.equity, 0.55);
  assert.deepEqual([a.next!.on, a.next!.yearsLeft, a.next!.mix.equity], ['2028-01-10', 5, 0.35]);
  const b = glide(t, 'house', '2029-06-01', P);
  assert.deepEqual([b.now.equity, b.next!.on, b.next!.mix.equity], [0.35, '2030-01-10', 0]);
  assert.equal(glide(t, 'house', '2031-01-01', P).next, null);
  assert.equal(glide(t, 'emergency', '2026-06-01', P).next, null);
  // Exactly five years away is under five tomorrow, so the change isn't announced for today.
  const five = glide({ ...t, from: '2028-01-10' }, 'house', '2028-01-10', P);
  assert.deepEqual([five.now.equity, five.next!.on], [0.35, '2030-01-10']);
  assert.ok(five.years < 5);
});

test('changing the plan starts a new path from the last figures, keeps the updates and moves the goal’s own fields', () => {
  const g: Goal = { ...goal('car', 200_000, 2), track: { ...at(twoYears(), '2027-01-10', 80_000, 85_000), holds: ['fund:1'] } };
  const next = replan(g as Goal & { track: Track }, { target: 180_000, by: '2028-07-10', now: '2027-01-20', risk: 'moderate' }, P);
  const t = next.track!;
  assert.deepEqual([t.began, t.from, t.by, t.lump, t.put], [FROM, '2027-01-20', '2028-07-10', 80_000, 85_000]);
  assert.deepEqual([next.target, next.years, next.saved], [180_000, 1, 80_000]);
  close(t.cost, willCost(180_000, '2028-07-10', '2027-01-20', P));
  assert.deepEqual([t.updates.length, latest(t), t.holds.join()], [1, null, 'fund:1']);
  assert.equal(changedElsewhere(next), false);
  assert.equal(plannedPut(t, '2027-01-20'), 85_000 + t.sip);
});

test('a reminder after 35 days without an update, counted from the start until there is one', () => {
  const t = twoYears();
  assert.equal(staleFor(t, '2026-02-14'), null); // day 35
  assert.equal(staleFor(t, '2026-02-15'), 36);
  assert.equal(staleFor(at(t, '2026-02-10', 1, 1), '2026-02-15'), null);
});

test('how sure it is grows with time, and says so when nothing is in shares', () => {
  const t = start(goal('retirement', 1_000_000, 20), { from: FROM, by: '2046-01-10', cost: 3_200_000, lump: 0, risk: 'moderate' }, P);
  const say = (on: string) => sureness(course(at(t, on, 50_000, 50_000), 'retirement', on, P)!);
  assert.match(say('2026-09-10'), /Not very sure/);
  assert.match(say('2028-01-10'), /fair sign/);
  assert.match(say('2031-01-10'), /good sign/);
  const s = twoYears();
  assert.match(sureness(course(at(s, '2026-09-10', 70_000, 79_200), 'car', '2026-09-10', P)!), /out of shares/);
});

const OWNED: HoldingsState = {
  version: 1, cash: 0, nextId: 4, holdings: [
    { id: 1, kind: 'stock', symbol: 'TCS', qty: 10, avg: 3_000 },
    { id: 2, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1_500, from: 'paper' },
    { id: 3, kind: 'fund', code: 119551, name: 'A fund', invested: 50_000, units: 100, value: null },
  ],
};
const row = (id: number, value: number | null, invested: number, equity: number): Row => ({
  id, kind: 'fund', key: '', label: `Holding ${id}`, invested, value, gain: null, gainPct: null, weight: null, sector: null, split: { equity, debt: 1 - equity, gold: 0 }, fromNav: true,
});

test('practice shares never count towards a real goal', () => {
  assert.deepEqual(realHoldings(OWNED).map(h => h.id), [1, 3]);
  const rows = [row(1, 40_000, 30_000, 1), row(2, 99_000, 15_000, 1), row(3, 60_000, 50_000, 0)];
  const h = held(OWNED, rows, ['stock:TCS', 'stock:INFY', 'fund:119551']); // INFY has since become a practice holding
  assert.deepEqual([h.value, h.invested, h.missing.length], [100_000, 80_000, 0]);
  close(h.mix!.equity, 0.4, 1e-9);
  const unpriced = held(OWNED, [row(1, null, 30_000, 1), rows[2]], ['stock:TCS', 'fund:119551']);
  assert.deepEqual([unpriced.value, unpriced.missing], [60_000, ['Holding 1']]);
  assert.equal(held(null, [], ['stock:TCS']).mix, null);
});

test('both plans of one fund are two holdings, and a goal keeps the one it has when its plan is put right', () => {
  const fund = (id: number, plan?: 'regular') => ({ id, kind: 'fund' as const, code: 119551, name: 'A fund', invested: 10_000, units: 1, value: null, ...(plan && { plan }) });
  const both = { ...OWNED, holdings: [fund(1), fund(2, 'regular')] };
  const rows = [row(1, 12_000, 10_000, 1), row(2, 11_000, 10_000, 1)];
  assert.equal(held(both, rows, ['fund:119551']).value, 12_000);
  assert.equal(held(both, rows, ['fund:119551-R']).value, 11_000);
  // Chosen as the direct plan, then put right to regular: still the goal's.
  const right = { ...OWNED, holdings: [fund(2, 'regular')] };
  assert.deepEqual(currentKeys(['fund:119551', 'stock:TCS'], right), ['fund:119551-R', 'stock:TCS']);
  assert.equal(held(right, [rows[1]], ['fund:119551']).value, 11_000);
  assert.deepEqual(currentKeys(['fund:119551'], null), ['fund:119551']);
});

test('one holding belongs to one goal', () => {
  let s = addGoal(addGoal(emptyState(), 'car'), 'house');
  s = { ...s, goals: s.goals.map(g => ({ ...g, track: twoYears() })) };
  s = claim(s, 1, ['stock:TCS', 'fund:119551']);
  s = claim(s, 2, ['stock:TCS']);
  assert.deepEqual(s.goals.map(g => g.track!.holds), [['fund:119551'], ['stock:TCS']]);
  assert.equal(ownerOf(s.goals, 'stock:TCS')?.id, 2);
  assert.equal(ownerOf(s.goals, 'stock:INFY'), null);
});

test('goals saved before this still load, and a plan survives a save by the classic page', () => {
  const old = '{"version":1,"goals":[{"id":1,"kind":"car","name":"Car","target":800000,"years":4,"saved":0}],"nextId":2,"monthlyBudget":null}';
  assert.deepEqual(parse(old)!.goals[0], { id: 1, kind: 'car', name: 'Car', target: 800_000, years: 4, saved: 0 });
  const s = parse(old)!;
  const track = { ...at(twoYears(), '2026-02-10', 9_000, 8_800), seen: { target: 800_000, years: 4, saved: 0 }, holds: ['stock:M&M'] };
  s.goals[0].track = track;
  const loaded = parse(JSON.stringify(s))!;
  assert.deepEqual(loaded.goals[0].track, track);
  // What the classic page does with every change: updateGoal on what it loaded, then save.
  const saved = parse(JSON.stringify(updateGoal(loaded, 1, { target: 900_000 })))!;
  assert.deepEqual(saved.goals[0].track, track);
  assert.equal(changedElsewhere(loaded.goals[0]), false);
  assert.equal(changedElsewhere(saved.goals[0]), true);
});

test('a damaged plan is dropped without losing the goal', () => {
  const base = { ...emptyState(), goals: [goal('car', 1, 1)], nextId: 2 };
  const load = (track: unknown) => parse(JSON.stringify({ ...base, goals: [{ ...base.goals[0], track }] }))!.goals[0];
  for (const bad of [null, 'x', {}, { ...twoYears(), by: FROM }, { ...twoYears(), from: '2026-02-31' }, { ...twoYears(), sip: -1 }, { ...twoYears(), risk: 'yolo' }, { ...twoYears(), seen: null }]) {
    assert.deepEqual(Object.keys(load(bad)), ['id', 'kind', 'name', 'target', 'years', 'saved']);
  }
  const t = load({ ...twoYears(), holds: ['stock:TCS', 'gold', 'stock:TCS'], updates: [{ on: '2026-03-01', value: 2, put: 2 }, { on: 'x' }, { on: '2026-02-01', value: 1, put: 1 }, { on: '2026-03-01', value: 3, put: 3 }] }).track!;
  assert.deepEqual(t.updates.map(u => [u.on, u.value]), [['2026-02-01', 1], ['2026-03-01', 3]]);
  assert.deepEqual(t.holds, ['stock:TCS']);
});

test('a goal shows the same mix before it is followed as on the day it is', () => {
  const from = '2026-12-25';
  for (const kind of ['house', 'emergency'] as GoalKind[]) for (const risk of ['conservative', 'moderate', 'aggressive'] as const) for (let years = 1; years <= 12; years++) {
    const t = start({ kind, target: 100_000, years, saved: 0 }, { from, by: addMonths(from, years * 12), cost: futureCost(100_000, years), lump: 0, risk }, P);
    assert.deepEqual(mix(startYears(years, risk, kind), risk, kind), glide(t, kind, from, P).now, `${kind}, ${risk}, ${years} years`);
  }
  assert.equal(startYears(7, 'moderate'), 7); // only a goal on the edge is read as under it
});

// ── over the years ──

/** A five-year house and a 25-year retirement, both at balanced risk, as someone would start them. */
const house = (from: string): Track => start(goal('house', 2_000_000, 5, 200_000), { from, by: addMonths(from, 60), cost: futureCost(2_000_000, 5), lump: 200_000, risk: 'moderate' }, P);
const retire = (from: string): Track => start(goal('retirement', 15_000_000, 25, 300_000), { from, by: addMonths(from, 300), cost: futureCost(15_000_000, 25), lump: 300_000, risk: 'moderate' }, P);
/** An update on the planned amounts, worth `part` of the plan's path after `month` months. */
const after = (t: Track, kind: GoalKind, month: number, part: number): Track => {
  const p = path(t, kind, P)[month];
  return at(t, p.day, p.normal * part, plannedPut(t, p.day));
};

test('where it is heading is a range, from a bad stretch up to the planning rates', () => {
  const t = after(house(FROM), 'house', 12, 1), day = '2027-01-10', c = course(t, 'house', day, P)!;
  assert.ok(c.finishLow < c.finish);
  close(c.finish, outlook(t, 'house', P).normal, 1);
  // A year has gone as planned, but there is more to lose now: the low end stays about where it was, and doesn't sink.
  assert.ok(c.finishLow > outlook(t, 'house', P).low * 0.99);
});

test('on the way, the range is as wide as what shares have done in just that time', () => {
  const t = retire(FROM), p = path(t, 'retirement', P), under = (m: number) => 1 - p[m].low / p[m].normal;
  // 70% in shares: a year in, a bad stretch leaves about a tenth less than planned; the flat 2 points said under 2%.
  assert.ok(under(12) > 0.08 && under(12) < 0.16, String(under(12)));
  const flat = path(t, 'retirement', { ...P, off: () => 0.02 });
  assert.ok(1 - flat[12].low / flat[12].normal < 0.02);
  assert.ok(under(24) < 0.13 && under(60) < 0.13);
  assert.deepEqual(outlook(t, 'retirement', P), { low: p.at(-1)!.low, normal: p.at(-1)!.normal });
  // Half off the way through a month too.
  const c = course(at(t, '2026-08-25', 100_000, plannedPut(t, '2026-08-25')), 'retirement', '2026-08-25', P)!;
  assert.ok(c.low > 0 && c.low < c.normal && c.finishLow < c.finish);
});

test('a wide range doesn’t hide payments that were missed', () => {
  const t = start(goal('retirement', 15_000_000, 25), { from: FROM, by: addMonths(FROM, 300), cost: futureCost(15_000_000, 25), lump: 0, risk: 'moderate' }, P);
  const day = addMonths(FROM, 12), full = path(t, 'retirement', P)[12], put = plannedPut(t, day);
  const weak = course(at(t, day, full.normal * 0.93, put), 'retirement', day, P)!;
  assert.equal(weak.state, 'on');
  assert.match(headline(weak, t, money), /^On course, about ₹[\d,]+ under the plan’s path but inside its range\.$/);
  const lazy = course(at(t, day, full.normal * (11 / 13), put * (11 / 13)), 'retirement', day, P)!; // two of 13 payments missed
  assert.equal(lazy.state, 'behind');
});

test('the range is set against the cost in words', () => {
  const say = (low: number, normal: number) => verdict({ low, normal }, 1_000_000, money);
  assert.equal(say(1_010_000, 1_100_000), 'Enough, even in a bad stretch.');
  assert.equal(say(950_000, 1_000_000), 'Enough if returns are as planned. In a bad stretch, about ₹50,000 short.');
  assert.equal(say(900_000, 940_000), 'Between ₹60,000 and ₹1,00,000 short.');
  const t = house(FROM);
  assert.deepEqual(leads(t, 'house', FROM, P), outlook(t, 'house', P));
  const used = after(t, 'house', 12, 0.9);
  assert.equal(leads(used, 'house', '2027-01-10', P).normal, course(used, 'house', '2027-01-10', P)!.finish);
});

test('in the last year, short of the goal is said as it is, even close to the path', () => {
  const t = after(house(FROM), 'house', 59, 0.95), day = path(t, 'house', P)[59].day, c = course(t, 'house', day, P)!;
  assert.ok(c.value > c.low);
  assert.equal(c.state, 'behind');
  assert.match(headline(c, t, money), /^About ₹1,2\d,\d{3} short of the goal, with 1 month left\.$/);
  const fine = after(house(FROM), 'house', 59, 0.995);
  assert.equal(course(fine, 'house', day, P)!.state, 'on');
  assert.deepEqual([0.4, 1, 11.9, 12, 23, 24, 35.6, 270].map(timeLeft), ['less than a month', '1 month', '11 months', '1 year', '23 months', '2 years', '3 years', '23 years']);
});

test('each way to close a gap says what it costs in rupees', () => {
  const t = at(twoYears(), '2027-01-10', 80_000, 85_000), c = course(t, 'car', '2027-01-10', P)!, o = options(t, 'car', c, '2027-01-10', P);
  assert.equal(o.extra, (12_300 - 8_800) * 11); // February to December
  close(o.later!.paid, 8_800 * o.later!.months, 0.01);
  close(o.later!.dearer, 224_720 * (1.06 ** (o.later!.months / 12) - 1), 0.01);
  close(o.smaller!.less, 224_720 / 1.06 - o.smaller!.today, 0.01);
});

test('a fall is seen through the money put in meanwhile', () => {
  // Shares down 25%: 17.5% off a retirement that has 70% in them.
  const fell = after(after(retire(FROM), 'retirement', 23, 1.02), 'retirement', 24, 0.825), day = latest(fell)!.on;
  const f = fall(fell, 'retirement', course(fell, 'retirement', day, P)!, P)!;
  assert.equal(f.since, '2027-12-10');
  assert.match(headline(course(fell, 'retirement', day, P)!, fell, money, true), /^Behind the plan by about ₹[\d,]+, after a fall\.$/);
  assert.ok(f.part > 0.17 && f.part < 0.2, String(f.part));
  // Taking a third out is not a fall, and neither is an ordinary bad month.
  const out = at(after(retire(FROM), 'retirement', 23, 1), day, latest(after(retire(FROM), 'retirement', 23, 1))!.value - 500_000, latest(after(retire(FROM), 'retirement', 23, 1))!.put - 500_000);
  assert.equal(fall(out, 'retirement', course(out, 'retirement', day, P)!, P), null);
  const slip = after(after(retire(FROM), 'retirement', 23, 1), 'retirement', 24, 0.95);
  assert.equal(fall(slip, 'retirement', course(slip, 'retirement', day, P)!, P), null);
});

test('with one figure after two years, a big shortfall by the market counts too; money out of shares doesn’t', () => {
  const t = after(house(FROM), 'house', 24, 0.9125), c = course(t, 'house', latest(t)!.on, P)!;
  assert.deepEqual([fall(t, 'house', c, P)!.since, Math.round(fall(t, 'house', c, P)!.part * 1000)], [null, 88]);
  // The same gap from not paying in is not the market's.
  const lazy = at(house(FROM), latest(t)!.on, 1_000_000, 960_000);
  assert.equal(fall(lazy, 'house', course(lazy, 'house', latest(t)!.on, P)!, P), null);
  const safe = after(after(house(FROM), 'house', 40, 1), 'house', 48, 0.85);
  assert.equal(fall(safe, 'house', course(safe, 'house', latest(safe)!.on, P)!, P), null);
});

test('the yearly look comes round a year after the start or the last one, and stops two months before the date', () => {
  const t = house(FROM);
  assert.deepEqual([lookDue(t, '2027-01-09'), lookDue(t, '2027-01-10'), lookDue(t, '2030-11-09'), lookDue(t, '2030-11-10')], [false, true, true, false]);
  const looked = { ...t, looked: '2027-02-01' };
  assert.equal(nextLook(looked), '2028-02-01');
  assert.equal(lookDue(looked, '2027-06-01'), false);
  // Changing the plan starts it again.
  assert.equal(nextLook({ ...looked, from: '2027-08-10' }), '2028-08-10');
});

test('a monthly amount of one’s own is kept, and says how much sooner it gets there', () => {
  const g = { ...goal('house', 2_000_000, 5, 200_000), track: after(house(FROM), 'house', 12, 1) };
  const ask = { target: 2_120_000, by: '2031-01-10', now: '2027-01-10', risk: 'moderate' as const };
  const same = replan(g, ask, P), more = replan(g, { ...ask, sip: 45_000 }, P), less = replan(g, { ...ask, sip: 10_000 }, P);
  assert.equal(sooner(same.track, 'house', P), 0);
  assert.equal(more.track.sip, 45_000);
  const months = sooner(more.track, 'house', P);
  assert.ok(months >= 8 && months <= 14, String(months));
  assert.ok(outlook(more.track, 'house', P).normal > more.track.cost);
  assert.equal(sooner(less.track, 'house', P), 0);
  assert.ok(outlook(less.track, 'house', P).normal < less.track.cost);
  assert.equal(changedElsewhere(more), false);
});

test('a plan changed on the day of an update doesn’t ask for that day’s payment twice', () => {
  const day = '2027-01-10', old = after(house(FROM), 'house', 12, 0.95), g = { ...goal('house', 2_000_000, 5, 200_000), track: old }, c = course(old, 'house', day, P)!;
  const ways = options(old, 'house', c, day, P);
  const next = replan(g, { target: 2_120_000, by: old.by, now: day, risk: 'moderate' }, P), n = next.track;
  assert.equal(n.sip, ways.sip); // what "Put in more" says is what the changed plan asks for
  assert.equal(plannedPut(n, day), latest(old)!.put);
  assert.equal(plannedPut(n, '2027-02-10'), latest(old)!.put + n.sip);
  const now = course(n, 'house', day, P)!;
  close(now.gap, 0, 0.01);
  assert.equal(headline(now, n, money), 'Your changed plan has just begun.');
  // With nothing changed but the plan's start, it leads to the same place.
  close(leads(replan(g, { target: 2_120_000, by: old.by, now: day, risk: 'moderate', sip: old.sip }, P).track, 'house', day, P).normal, c.finish, 1);
});

test('the step the plan has just taken is remembered for a year', () => {
  const t = house(FROM); // 35% in shares, none from 10 January 2028
  assert.equal(lastStep(t, 'house', '2027-06-01', P), null);
  assert.deepEqual(lastStep(t, 'house', '2028-01-10', P), { on: '2028-01-10', equity: 0.35 });
  assert.deepEqual(lastStep(t, 'house', '2028-12-01', P), { on: '2028-01-10', equity: 0.35 });
  assert.equal(lastStep(t, 'house', '2029-02-01', P), null);
  assert.deepEqual(lastStep({ ...t, from: '2028-01-10' }, 'house', '2028-02-01', P), { on: '2028-01-10', equity: 0.35 }); // changed since: the money is where it was
  assert.equal(lastStep(house('2028-01-10'), 'house', '2028-02-01', P), null); // five years away from the start
});

test('what is in shares and the yearly look are kept, and a plan without them loads as it was', () => {
  const plain = after(house(FROM), 'house', 3, 1), s = { ...emptyState(), goals: [{ ...goal('house', 2_000_000, 5, 200_000), track: plain }], nextId: 2 };
  assert.deepEqual(parse(JSON.stringify(s))!.goals[0].track, plain);
  const full = { ...plain, looked: '2027-01-12', updates: [{ on: '2026-04-10', value: 300_000, put: 290_000, shares: 105_000 }] };
  const load = (track: unknown) => parse(JSON.stringify({ ...s, goals: [{ ...s.goals[0], track }] }))!.goals[0].track!;
  assert.deepEqual(load(full), full);
  assert.equal(load({ ...full, updates: [{ ...full.updates[0], shares: 400_000 }] }).updates[0].shares, 300_000); // never more than it all
  const bad = load({ ...full, looked: 'x', updates: [{ ...full.updates[0], shares: -5 }] });
  assert.deepEqual([bad.looked, 'shares' in bad.updates[0]], [undefined, false]);
});
