// node --test lib/whole.test.ts
// Thousands of made-up people, each with things they own, goals, a plan and new money: every rupee is counted once, whatever they have told us.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directShare, KINDS, mix, parse, PLANNER, SPLIT_RULES, startYears, type Away, type Goal, type GoalsState, type Mix, type Risk } from './goals.ts';
import { addMonths, course, holdingKey, plannedPut, realHoldings, setAside, start } from './goalTrack.ts';
import { emptyHoldings, parse as parseList, type HoldingsState } from './holdings.ts';
import { effectiveMix, splitMoney, type Mode } from './invest.ts';
import { now } from './money.ts';
import { asOfToday, CASH_KEY, fitNew, listFrom, planned, planOf, wholeOf, type Given, type Parts, type Whole } from './whole.ts';
import { rows, type FundQuote, type StockQuote } from './worth.ts';

const DAY = '2027-01-02', RISKS: Risk[] = ['conservative', 'moderate', 'aggressive'];
function dice(seed: number) {
  const next = () => { seed = (seed * 1_664_525 + 1_013_904_223) >>> 0; return seed / 2 ** 32; };
  return { next, to: (n: number) => Math.floor(next() * n), one: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] };
}
type Dice = ReturnType<typeof dice>;
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} and ${b}`);

const KIND: [string, string, string | null][] = [['Equity', 'Flexi Cap', null], ['Debt', 'Liquid', null], ['Hybrid', 'Aggressive Hybrid', null], ['Other', 'Gold', 'Gold'], ['Index Fund', 'Index Fund (Equity)', 'NIFTY 50']];
const funds = Object.fromEntries(KIND.map(([group, category, tracks], i) => [i + 1, { code: i + 1, name: `Fund ${i}`, group, category, tracks, nav: 17.3 * (i + 1), nav_date: DAY } as unknown as FundQuote]));
const stocks: Record<string, StockQuote> = Object.fromEntries(['INFY', 'TCS', 'ITC'].map((symbol, i) => [symbol, { symbol, name: symbol, sector: null, sector_label: null, price: 401.5 * (i + 1) }])); // ZEE has no price
const big = (d: Dice) => d.to(10 ** (3 + d.to(5)));

function someList(d: Dice): HoldingsState | null {
  if (d.to(8) === 0) return null;
  const s: HoldingsState = { ...emptyHoldings(), cash: d.to(2) ? big(d) : 0, ...(d.to(6) === 0 && { cashFrom: 'paper' as const }) };
  for (const symbol of ['INFY', 'TCS', 'ITC', 'ZEE']) if (d.to(3) === 0) s.holdings.push({ id: s.nextId++, kind: 'stock', symbol, qty: 1 + d.to(300), avg: 100, ...(d.to(5) === 0 && { from: 'paper' as const }) });
  for (const code of [1, 2, 3, 4, 5]) if (d.to(3) === 0) s.holdings.push({ id: s.nextId++, kind: 'fund', code, name: `Fund ${code}`, invested: 1000, ...(d.to(2) ? { units: d.to(9000) + 0.125, value: null } : { units: null, value: big(d) }) });
  return parseList(JSON.stringify(s));
}
function someGoals(d: Dice, list: HoldingsState | null): Goal[] {
  const keys = [...realHoldings(list).map(holdingKey), CASH_KEY, 'fund:999'], from = listFrom(list);
  return Array.from({ length: d.to(6) }, (_, i) => {
    const kind = d.one(KINDS).id, years = 1 + d.to(25), saved = d.to(4) ? big(d) : 0, target = 1000 + big(d);
    const holds = keys.filter(() => d.to(4) === 0), away: Away | undefined = d.to(2) ? { rupees: d.to(2) ? 'all' : big(d), from: 1 + d.to(from + 3) } : undefined;
    const g: Goal = { id: i + 1, kind, name: `G${i}`, target, years, saved, split: 2, ...(away && { away }) };
    if (d.to(2)) return { ...g, holds };
    const began = addMonths(DAY, -d.to(40)), by = addMonths(began, years * 12), t = start(g, { from: began, by, cost: target * 1.5, lump: saved, risk: d.one(RISKS) }, PLANNER), value = big(d);
    return { ...g, track: { ...t, holds, updates: d.to(2) ? [{ on: addMonths(DAY, -d.to(3)), value, put: big(d), ...(d.to(2) && { shares: d.to(value + 1) }) }] : [] } };
  });
}
interface Person { list: HoldingsState | null; state: GoalsState; given: Given; whole: Whole; risk: Risk }
function person(seed: number): Person {
  const d = dice(seed), list = someList(d), risk = d.one(RISKS), capital = d.to(2) ? big(d) : null, looseIn = d.one([undefined, 'list', 1 + d.to(listFrom(list) + 2)] as const);
  const raw: GoalsState = { version: 1, goals: someGoals(d, list), nextId: 9, monthlyBudget: null, toldBad: true, ...(looseIn && { looseIn }), ...(d.to(2) && { loose: { of: capital, rest: big(d) } }) };
  const state = parse(JSON.stringify(raw))!, n = now(state.goals, capital, state.loose, { setAside });
  const given: Given = { goals: state.goals, list, rows: list ? rows(list, stocks, funds) : [], rest: n.rest, looseIn: state.looseIn, unsure: !!n.ask, risk, day: DAY, mix };
  return { list, state, given, whole: wholeOf(given), risk };
}
const sum = (p: Partial<Parts>) => Object.values(p).reduce((a, v) => a + v, 0);
const PEOPLE = 6_000;

test('each rupee once: the parts add up to the total, and nothing is negative', () => {
  let linked = 0, asked = 0, away = 0, unpriced = 0;
  for (let i = 1; i <= PEOPLE; i++) {
    const { whole: w, list, given, state } = person(i), at = `person ${i}`;
    assert.deepEqual(parse(JSON.stringify(state)), state, `${at}: saved and read back`);
    close(w.total, w.list + w.away, `${at}: in the list and not`);
    close(w.total, w.goals + w.free, `${at}: for goals and not`);
    close(sum(w.parts), w.total, `${at}: shares, bonds, gold and cash`);
    close(sum(w.awayParts), w.away, `${at}: what isn't in the list`);
    for (const [k, v] of [...Object.entries(w.parts), ...Object.entries(w.awayParts), ['free', w.free], ['away', w.away], ['invest', w.invest.away]] as [string, number][]) assert.ok(v >= 0, `${at}: ${k} is ${v}`);
    const real = new Set(realHoldings(list).map(h => h.id)), own = given.rows.filter(r => real.has(r.id)).reduce((a, r) => a + (r.value ?? 0), 0) + (list && !list.cashFrom ? list.cash : 0);
    close(w.list, own, `${at}: the list`);
    assert.ok(w.companies <= w.parts.equity + 1e-6 && w.cash <= w.list, at);
    let inside = 0;
    for (const p of w.places) {
      assert.ok(p.inList >= 0 && p.maybe >= 0 && p.away >= 0, at);
      close(p.value, p.inList + p.maybe + p.away, `${at}: ${p.goal.name}`);
      inside += p.inList + p.maybe;
      if (p.linked) linked++; if (p.ask) asked++; if (p.away) away++; if (p.missing.length) unpriced++;
    }
    assert.ok(inside + (w.invest.rupees - w.invest.away) <= w.list + 1e-6 * Math.max(1, w.list), `${at}: more in the list than there is`);
  }
  assert.ok(linked > 2_500 && asked > 1_500 && away > 2_500 && unpriced > 150, `${linked}, ${asked}, ${away}, ${unpriced}`); // or it tested nothing
});

test('until they say, the total is the least there can be, and no answer makes it less', () => {
  for (let i = 1; i <= PEOPLE; i++) {
    const { given, whole: w, list } = person(i), from = listFrom(list);
    // Nothing said and nothing linked: the larger of the two, as all of the smaller could be in it.
    const bare = given.goals.map((g): Goal => ({ ...g, holds: undefined, away: undefined, ...(g.track && { track: { ...g.track, holds: [] } }) }));
    const b = wholeOf({ ...given, goals: bare, looseIn: undefined });
    close(b.total, Math.max(b.list, b.goals + b.invest.rupees), `person ${i}: nothing said`);
    const apart = wholeOf({ ...given, goals: bare.map(g => ({ ...g, away: { rupees: 'all' as const, from } })), looseIn: from });
    close(apart.total, apart.list + apart.goals + apart.invest.rupees, `person ${i}: all of it is other money`);
    assert.ok(!apart.places.some(p => p.ask) && !apart.invest.ask);
    assert.ok(w.total <= wholeOf({ ...given, goals: given.goals.map(g => (g.away ? { ...g, away: { ...g.away, from } } : g)), looseIn: given.looseIn === 'list' ? 'list' : from }).total + 1e-6 * w.total, `person ${i}: an answer made it less`);
    close(w.total, wholeOf({ ...given, goals: [...given.goals].reverse() }).total, `person ${i}: another order`);
  }
});

test('a goal goes by what it has in the list today, on every page', () => {
  let live = 0;
  for (let i = 1; i <= PEOPLE; i++) for (const p of person(i).whole.places) {
    const g = asOfToday(p, DAY, plannedPut), t = g.track, past = t && (DAY >= t.by || DAY < t.from);
    if (!p.linked || p.missing.length || p.ask === 'rest' || past) { assert.equal(g, p.goal); continue; }
    assert.ok(Math.abs(setAside(g) - p.value) <= 0.5, `person ${i}: ${setAside(g)} and ${p.value}`);
    if (t) { const c = course(t, g.kind, DAY, PLANNER)!; assert.equal(c.value, Math.round(p.value)); assert.ok(Number.isFinite(c.finish) && c.finish >= 0); assert.deepEqual(t.holds, p.goal.track!.holds); }
    live++;
  }
  assert.ok(live > 2_000, String(live));
});

/** How far the whole is from its plan, in rupees: cash counts as bonds. */
const off = (have: Mix, plan: Mix) => Math.abs(have.equity - plan.equity) + Math.abs(have.debt - plan.debt) + Math.abs(have.gold - plan.gold);
const plus = (a: Mix, m: Mix, n: number): Mix => ({ equity: a.equity + m.equity * n, debt: a.debt + m.debt * n, gold: a.gold + m.gold * n });

test('new money: all of it placed, never more in shares than its years allow, and the whole gets nearer to the plan', () => {
  const seen = { over: 0, some: 0, under: 0, close: 0, none: 0 };
  for (let i = 1; i <= PEOPLE; i++) {
    const { whole: w, risk } = person(i), d = dice(i + 99_999), mode: Mode = d.one(['once', 'monthly']), years = 1 + d.to(20), amount = 100 + d.to(10 ** (3 + d.to(4))), day = DAY;
    const from = startYears(years, risk), own = mix(from, risk), rest = mix(d.one([0.25, 1, 2.9, 5]), risk);
    const f = fitNew({ whole: w, amount, once: mode === 'once', own, rest, directShare: directShare(from, risk, 1e6, 0), risk, day, mix });
    const money = { amount, mode, years, risk }, usual = splitMoney(money, SPLIT_RULES), slices = f ? splitMoney(money, { ...SPLIT_RULES, mix: () => f.mix }).slices : usual.slices, at = `person ${i}, ${amount} ${mode} for ${years} years`;
    assert.equal(slices.reduce((a, s) => a + s.amount, 0), amount, at);
    assert.ok(slices.every(s => s.amount > 0), at);
    const is = effectiveMix(slices);
    assert.ok(is.equity <= own.equity + 1e-9, `${at}: ${is.equity} in shares, its years allow ${own.equity}`);
    if (years <= 3) assert.ok(f === null && is.equity === 0, `${at}: money needed soon is in shares`);
    if (!f) { seen.none++; continue; }
    seen[f.says]++;
    close(f.mix.equity + f.mix.debt + f.mix.gold, 1, at);
    assert.ok(f.mix.equity >= 0 && f.mix.debt >= -1e-9 && f.mix.gold >= 0, at);
    assert.ok(f.before <= w.total + 1e-6 && f.has <= f.before + 1e-6 * w.total && f.plan <= f.after + 1e-6 * f.after, at);
    const n = f.after - f.before, plan = planned(w.places, f.before, rest, risk, day, mix), then = plus(plan, own, n);
    const have: Mix = { equity: w.parts.equity, gold: w.parts.gold, debt: f.before - w.parts.equity - w.parts.gold };
    const was = off(have, plan) / f.before, fitted = off(plus(have, f.mix, n), then) / f.after, plain = off(plus(have, own, n), then) / f.after;
    assert.ok(fitted <= was + 1e-9, `${at}: further from the plan, ${was} then ${fitted}`);
    assert.ok(fitted <= plain + 1e-9, `${at}: the usual split comes nearer, ${plain} and ${fitted}`);
  }
  assert.ok(Object.values(seen).every(n => n > 100), JSON.stringify(seen));
});

const LIST: HoldingsState = { version: 1, nextId: 3, cash: 0, holdings: [{ id: 1, kind: 'fund', code: 1, name: 'F', invested: 1, units: null, value: 200_000 }, { id: 2, kind: 'fund', code: 2, name: 'B', invested: 1, units: null, value: 100_000 }] };
const given = (goals: Goal[], list = LIST, more: Partial<Given> = {}): Given => ({ goals, list, rows: rows(list, stocks, funds), rest: null, risk: 'moderate', day: DAY, mix, ...more });
const house: Goal = { id: 1, kind: 'house', name: 'Home', target: 1_000_000, years: 7, saved: 200_000, split: 2 };

test('the same fund in a goal and in the list counts once, and what is somewhere else is added', () => {
  const ask = wholeOf(given([house]));
  assert.deepEqual([ask.total, ask.least, ask.places[0].ask, ask.free], [300_000, true, 'same', 100_000]);
  const same = wholeOf(given([{ ...house, holds: ['fund:1'] }]));
  assert.deepEqual([same.total, same.least, same.places[0].inList, same.free], [300_000, false, 200_000, 100_000]);
  const other = wholeOf(given([{ ...house, away: { rupees: 'all', from: 3 } }]));
  assert.deepEqual([other.total, other.least, other.away], [500_000, false, 200_000]);
  const both = wholeOf(given([{ ...house, holds: ['fund:1'], away: { rupees: 50_000, from: 3 } }]));
  assert.deepEqual([both.total, both.places[0].value, both.free], [350_000, 250_000, 100_000]);
});

test('something added after they said it was other money may have been bought with it', () => {
  const more: HoldingsState = { ...LIST, nextId: 4, holdings: [...LIST.holdings, { id: 3, kind: 'fund', code: 5, name: 'N', invested: 1, units: null, value: 150_000 }] };
  const w = wholeOf(given([{ ...house, away: { rupees: 'all', from: 3 } }], more));
  assert.deepEqual([w.total, w.places[0].ask, w.places[0].maybe, w.places[0].away], [500_000, 'since', 150_000, 50_000]);
});

test('a goal sold out of the list is asked about again, and one whose last figure is well above it too', () => {
  const sold = wholeOf(given([{ ...house, holds: ['stock:TCS'], away: { rupees: 50_000, from: 3 } }]));
  assert.deepEqual([sold.places[0].linked, sold.places[0].ask], [false, 'same']);
  const t = start(house, { from: '2026-01-02', by: '2034-01-02', cost: 1_500_000, lump: 0, risk: 'moderate' }, PLANNER);
  const followed: Goal = { ...house, track: { ...t, holds: ['fund:2'], updates: [{ on: '2026-12-02', value: 400_000, put: 300_000 }] } };
  const w = wholeOf(given([followed]));
  assert.deepEqual([w.places[0].ask, w.places[0].value, w.least], ['rest', 100_000, true]);
  assert.equal(asOfToday(w.places[0], DAY, plannedPut), followed); // and it isn't called behind for that
});

test('practice money is in no total', () => {
  const list: HoldingsState = { ...LIST, cash: 70_000, cashFrom: 'paper', holdings: [...LIST.holdings, { id: 3, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1, from: 'paper' }] };
  assert.equal(wholeOf(given([], list)).total, 300_000);
});

test('too much in shares: new money goes to bonds and gold; too little: as much in shares as its own years allow', () => {
  const only = (code: number): HoldingsState => ({ ...LIST, holdings: [{ id: 1, kind: 'fund', code, name: 'F', invested: 1, units: null, value: 400_000 }] });
  const own = mix(startYears(7, 'moderate'), 'moderate'), ask = (list: HoldingsState, amount = 100_000, more: Partial<Given> = {}) => fitNew({ whole: wholeOf(given([], list, more)), amount, once: true, own, rest: own, directShare: 0, risk: 'moderate', day: DAY, mix })!;
  const over = ask(only(1)), under = ask(only(2));
  assert.deepEqual([over.says, over.mix.equity, over.before, over.has, over.after, Math.round(over.plan)], ['over', 0, 400_000, 400_000, 500_000, 275_000]);
  assert.deepEqual([under.says, under.mix.equity], ['under', own.equity]);
  // The cash in the list, and what the profile has to invest, is this money and not something beside it.
  assert.equal(ask({ ...only(1), cash: 100_000 }).before, 400_000);
  assert.equal(ask(only(1), 100_000, { rest: 150_000, looseIn: 3 }).before, 450_000);
});

test('a goal counts by its own time, and an emergency fund never as shares', () => {
  const soon = planOf({ ...house, years: 2 }, 'aggressive', DAY, mix), fund = planOf({ ...house, kind: 'emergency', years: 20 }, 'aggressive', DAY, mix);
  assert.deepEqual([soon.equity, fund.equity], [0, 0]);
  const w = wholeOf(given([{ ...house, kind: 'emergency', away: { rupees: 'all', from: 3 } }]));
  assert.equal(w.awayParts.cash, 200_000);
});

test('goals saved before this load as they were', () => {
  const old = '{"version":1,"goals":[{"id":1,"kind":"house","name":"Home","target":1000000,"years":7,"saved":200000,"split":2}],"nextId":2,"monthlyBudget":5000,"loose":{"of":null,"rest":10}}';
  assert.equal(JSON.stringify(parse(old)), old);
  const odd = parse(JSON.stringify({ version: 1, nextId: 2, looseIn: 'there', goals: [{ ...house, holds: ['fund:1', 7, 'x'], away: { rupees: -5, from: 1 } }, { ...house, id: 2, holds: ['fund:1'] }] }))!;
  assert.deepEqual([odd.looseIn, odd.goals[0].holds, odd.goals[0].away, odd.goals[1].holds], [undefined, ['fund:1'], undefined, undefined]);
});
