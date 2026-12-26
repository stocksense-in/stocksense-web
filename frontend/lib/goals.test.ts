// node --test lib/goals.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  badMeans, badOff, BAD_PARTS, BAD_POINTS, FLAT, inCompanies, withLess, addGoal, feesNote, INFLATION, PRICES, aimFor, categories, directShare, emptyState, fundInOrder, futureCost, growthPath, heldMix, MAX_GOALS, mix, mixRate,
  monthlySip, parse, plan, reaches, removeGoal, savePlan, fundYears, sipFor, updateGoal,
} from './goals.ts';

const close = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

const DEBT = { equity: 0, debt: 1, gold: 0 }, SHARES = { equity: 1, debt: 0, gold: 0 };

test('a ₹10,000 SIP for 10 years, all in shares at the planning rate of 11%', () => {
  // (1.11^10 - 1) / i * (1 + i) * 10,000 with i = 1.11^(1/12) - 1, paid at the start of each month
  const i = 1.11 ** (1 / 12) - 1, g = growthPath(120, () => SHARES);
  close(reaches(10_000, 0, g), ((1.11 ** 10 - 1) / i) * (1 + i) * 10_000, 1);
  close(reaches(0, 100_000, g), 283_942, 1);
  close(reaches(1_000, 0, growthPath(24, () => DEBT, { off: () => 0.07 })), 24_000, 1e-6); // no growth at all
});

test('when the mix moves, each stretch earns its own rate', () => {
  // two years in shares, then three in bonds
  close(reaches(0, 100_000, growthPath(60, left => (left > 3 ? SHARES : DEBT))), 100_000 * 1.11 ** 2 * 1.07 ** 3, 0.01);
});

test('the SIP needed is the inverse of the future value', () => {
  const g = growthPath(84, left => mix(left, 'moderate')), sip = sipFor(2_000_000, 200_000, g);
  close(reaches(sip, 200_000, g), 2_000_000, 0.5);
  assert.equal(sipFor(100_000, 500_000, g), 0); // what's saved already covers it
});

test('costs grow with inflation', () => {
  close(futureCost(1_000_000, 10), 1_790_848, 1);
});

test('shorter goals hold less equity, and the mix always adds up', () => {
  assert.deepEqual(mix(2, 'aggressive'), { equity: 0, gold: 0, debt: 1 });
  assert.ok(mix(4, 'moderate').equity < mix(10, 'moderate').equity);
  assert.ok(mix(10, 'conservative').equity < mix(10, 'aggressive').equity);
  for (const y of [1, 3, 4, 6, 9, 30]) {
    for (const r of ['conservative', 'moderate', 'aggressive'] as const) {
      const m = mix(y, r);
      close(m.equity + m.debt + m.gold, 1, 1e-9);
    }
  }
  close(mixRate({ equity: 1, debt: 0, gold: 0 }), 0.11, 1e-12);
  close(mixRate({ equity: 0, debt: 1, gold: 0 }, 0.02), 0.05, 1e-12);
});

test('fund categories follow the horizon', () => {
  assert.deepEqual(categories(0.5, 'moderate').equity, []);
  assert.equal(categories(0.5, 'moderate').debt[0].name, 'Liquid Fund');
  assert.ok(categories(4, 'moderate').equity.some(c => c.name.startsWith('Balanced')));
  assert.ok(!categories(10, 'conservative').equity.some(c => c.name === 'Mid Cap Fund'));
  assert.ok(categories(10, 'aggressive').equity.some(c => c.name === 'Small Cap Fund'));
  assert.ok(!categories(6, 'aggressive').equity.some(c => c.name === 'Small Cap Fund'));
  assert.deepEqual(categories(5, 'aggressive', 'emergency').debt.map(c => c.name), ['Liquid Fund']);
  assert.deepEqual(mix(5, 'aggressive', 'emergency'), { equity: 0, gold: 0, debt: 1 });
});

test('direct stocks only for long goals with enough money to spread', () => {
  assert.equal(directShare(3, 'aggressive', 1e6, 1e5), 0);
  assert.equal(directShare(10, 'conservative', 1e6, 1e5), 0);
  assert.equal(directShare(10, 'moderate', 50_000, 5_000), 0);
  assert.equal(directShare(10, 'moderate', 200_000, 0), 0.2);
  assert.equal(directShare(10, 'aggressive', 0, 12_000), 0.3);
});

test('the bad case: worse for shorter times and more shares, never nearer the planning rate than before', () => {
  assert.ok(BAD_POINTS.every(r => r.length === BAD_PARTS.length && r.every((v, i) => v >= FLAT * 100 && (i === 0 || v >= r[i - 1]))));
  assert.ok(BAD_POINTS.slice(1).every((r, y) => r.every((v, i) => v <= BAD_POINTS[y][i])));
  close(badOff(1, 1), 0.22, 1e-12);
  close(badOff(2, 0.7), 0.08, 1e-12);
  close(badOff(1.5, 0.625), (11.5 + 15 + 6 + 8) / 400, 1e-12);      // halfway both ways
  assert.deepEqual([badOff(0.2, 0.2), badOff(30, 1), badOff(5, -0.1), badOff(4, 1.1)].map(v => Math.round(v * 1e4)), [450, 300, 200, 650]);
});

test('a bad stretch is as risky as the time it holds shares', () => {
  // A year in shares and then four in bonds: 22 points off for the year, 2 off the rest.
  const at = (left: number) => (left > 4 ? SHARES : DEBT), g = growthPath(60, at, { off: badOff });
  close(g[12], 0.89, 1e-9);
  close(g[60], 0.89 * 1.05 ** 4, 1e-9);
  // From the second year on there is nothing in shares, so nothing of theirs is left in the figure; a path ends with its stretch.
  const later = growthPath(60, at, { off: badOff, from: 12 });
  close(later[60] / later[12], 1.05 ** 4, 1e-9);
  assert.equal(growthPath(60, at, { off: badOff, to: 6.5 }).length, 8);
  // The same money in shares throughout: three years take 8.5 points a year, twenty take 3.
  close(growthPath(36, () => SHARES, { off: badOff })[36], 1.025 ** 3, 1e-9);
  close(growthPath(240, () => SHARES, { off: badOff })[240], 1.08 ** 20, 1e-9);
});

test('the evidence is said to be as thin as it is', () => {
  assert.match(badMeans(1), /at most 1 in 10 past stretches of this length did worse in the same mix\. The worst/);
  assert.match(badMeans(5), /hold only 3 separate stretches this long/);
  assert.match(badMeans(9), /hold only 2 separate/);
  assert.match(badMeans(20), /careful guess/);
  assert.doesNotMatch(badMeans(20), /1 in 10/);
});

test('a plan: a bad stretch needs a bigger SIP', () => {
  const s = addGoal(emptyState(), 'house');
  const p = plan(s.goals[0], 'moderate');
  assert.ok(p.cost > s.goals[0].target);
  assert.ok(p.sipIfBad > p.sip && p.sip > 0);
  close(reaches(p.sip, 0, growthPath(84, left => mix(left, 'moderate'))), p.cost, 1);
  // More than if today's mix, with its higher rate, were kept to the end.
  assert.ok(p.sip > sipFor(p.cost, 0, growthPath(84, () => p.mix)) * 1.02);
});

test('money that starts in another mix keeps it until the planner first moves, and an emergency part never goes into shares', () => {
  const start = { equity: 0.6, debt: 0.4, gold: 0 }, at = heldMix(start, 0.2, 10, 'moderate');
  assert.deepEqual([at(10), at(8)], [start, start]);
  const later = at(6), plan6 = mix(6, 'moderate');
  close(later.equity, plan6.equity * 0.8, 1e-9);
  close(later.equity + later.debt + later.gold, 1, 1e-9);
  assert.equal(at(2).debt, 1);
});

test('companies wait for time, comfort with falls and enough money, and the plan says which is missing', () => {
  assert.deepEqual(inCompanies(50_000, 7, 'moderate'), { rupees: 0, why: 'size' });
  assert.deepEqual(inCompanies(500_000, 7, 'moderate'), { rupees: 55_000, why: null }); // a fifth of the 55% in shares
  assert.equal(inCompanies(500_000, 7, 'conservative').why, 'risk');
  assert.equal(inCompanies(500_000, 5, 'moderate').why, 'time');
  assert.equal(inCompanies(500_000, 3, 'moderate').why, 'soon');
  assert.equal(inCompanies(10_000, 7, 'moderate', true).why, 'size');
  assert.equal(inCompanies(25_000, 7, 'moderate', true).why, null);
});

test('less a month than a goal needs still reaches part of it, or all of it later', () => {
  const g = { ...addGoal(emptyState(), 'house').goals[0], years: 5 }; // ₹20 lakh, about ₹37,200 a month
  const { aim, years } = withLess(g, 10_000, 'moderate');
  assert.ok(aim > 500_000 && aim < 600_000, `${aim}`);
  // Going for that amount asks for no more than there is, and so does the later date; a year sooner would.
  assert.ok(monthlySip(plan({ ...g, target: aim }, 'moderate').sip) <= 10_000);
  assert.ok(years !== null && monthlySip(plan({ ...g, years }, 'moderate').sip) <= 10_000);
  assert.ok(monthlySip(plan({ ...g, years: years! - 1 }, 'moderate').sip) > 10_000);
  assert.equal(withLess(g, 100, 'moderate').years, null);
  assert.equal(withLess(g, 40_000, 'moderate').years, 5);
});

test('goals can be added, edited within limits, removed, and read back', () => {
  let s = addGoal(addGoal(emptyState(), 'house'), 'retirement');
  assert.deepEqual(s.goals.map(g => g.id), [1, 2]);
  s = updateGoal(s, 1, { years: 0, target: -5, name: 'x'.repeat(100) });
  assert.equal(s.goals[0].years, 1);
  assert.equal(s.goals[0].target, 0);
  assert.equal(s.goals[0].name.length, 60);
  s = removeGoal(s, 2);
  const back = parse(JSON.stringify({ ...s, monthlyBudget: 15_000 }));
  assert.deepEqual(back, { ...s, monthlyBudget: 15_000 });
  assert.equal(back?.nextId, 3);
  // Goals from before the bad case came from past stretches still load, and are known to be from before.
  assert.equal(back?.toldBad, true);
  const old = parse('{"version":1,"goals":[{"id":1,"kind":"house","name":"H","target":5,"years":4,"saved":0}],"nextId":2,"monthlyBudget":null}');
  assert.deepEqual([old?.goals.length, old && 'toldBad' in old], [1, false]);
  for (const bad of [null, '', '{', '{"version":2,"goals":[]}', '{"version":1}']) assert.equal(parse(bad), null);
  assert.equal(parse('{"version":1,"goals":[{"id":1,"kind":"yacht"}],"nextId":2}')?.goals.length, 0);
});

test('when money is short, the emergency fund comes first, then the soonest goal, and no more than the budget is used', () => {
  let s = addGoal(addGoal(addGoal(emptyState(), 'retirement'), 'house'), 'emergency');
  s = updateGoal(s, 3, { years: 30 }); // first even when it is far off
  const order = fundInOrder(s.goals, [53_000, 22_500, 20_400], 30_000);
  assert.deepEqual(order.map(x => [x.goal.kind, x.gets]), [['emergency', 20_400], ['house', 9_600], ['retirement', 0]]);
  assert.equal(order.reduce((a, x) => a + x.gets, 0), 30_000);
});

test('a monthly amount is rounded up to ₹100 and never disappears', () => {
  assert.deepEqual([0, 12, 22_400, 22_401].map(monthlySip), [0, 100, 22_400, 22_500]);
});

test('a plan kept as a goal asks for no more than was put in', () => {
  for (const years of [1, 4, 7, 20]) for (const risk of ['conservative', 'moderate', 'aggressive'] as const) {
    const once = savePlan(emptyState(), { invested: { target: aimFor(40_000, 0, years, risk), saved: 40_000, years } });
    assert.equal(plan(once!.state.goals[0], risk).sip, 0);
    const sip = savePlan(emptyState(), { invested: { target: aimFor(0, 5_000, years, risk), saved: 0, years }, budget: 5_000 });
    assert.equal(monthlySip(plan(sip!.state.goals[0], risk).sip), 5_000);
    assert.equal(sip!.state.monthlyBudget, 5_000);
  }
});

test('an emergency fund a plan fills asks for no more a month than the plan puts in, once it is saved as a goal', () => {
  for (const [target, monthly] of [[36_000, 500], [180_000, 5_000], [120_000, 1_000], [60_000, 30_000]]) {
    const years = fundYears(target, 0, monthly, 'moderate')!;
    const { state } = savePlan(emptyState(), { emergency: { target, saved: 0, years }, budget: monthly })!;
    assert.ok(monthlySip(plan(state.goals[0], 'moderate').sip) <= monthly, `${target} at ${monthly}`);
    assert.ok(years * 12 * monthly >= target, 'never sooner than the money adds up');
  }
  assert.equal(fundYears(180_000, 0, 500, 'moderate'), null, 'prices rise faster than ₹500 a month grows');
});

test('keeping a plan updates the emergency fund already there, keeps a budget already set, and says when goals are full', () => {
  const before = { ...addGoal(emptyState(), 'emergency'), monthlyBudget: 9_000 };
  const kept = savePlan(before, { emergency: { target: 180_000, saved: 60_000, years: 3 }, invested: { target: 50_000, saved: 40_000, years: 7 }, budget: 5_000 })!;
  assert.deepEqual(kept.state.goals.map(g => [g.kind, g.target, g.saved, g.years]), [['emergency', 180_000, 60_000, 1], ['wealth', 50_000, 40_000, 7]]);
  assert.equal(kept.id, 2);
  assert.equal(kept.state.monthlyBudget, 9_000);
  // The amount is this plan's alone, so it can't be the budget for goals that already ask for money.
  assert.equal(savePlan(addGoal(emptyState(), 'car'), { invested: { target: 50_000, saved: 0, years: 7 }, budget: 5_000 })!.state.monthlyBudget, null);
  assert.equal(savePlan(addGoal(emptyState(), 'emergency'), { invested: { target: 50_000, saved: 0, years: 7 }, budget: 5_000 })!.state.monthlyBudget, 5_000);
  let full = emptyState();
  for (let i = 0; i < MAX_GOALS; i++) full = addGoal(full, 'car');
  assert.equal(savePlan(full, { invested: { target: 1, saved: 1, years: 1 } }), null);
});

test('education has no yearly rise of its own, because official prices give it none', () => {
  const yearly = (index: number) => (index / 100) ** (1 / (PRICES.to - PRICES.from + 0.5)) - 1; // 2012 is an average, so from its middle to December
  const education = yearly(PRICES.education), all = yearly(PRICES.all);
  assert.ok(Math.abs(education - all) < 0.005 && education < INFLATION && all < INFLATION);
  assert.equal(Math.round(education * 100), Math.round(all * 100)); // the note gives one figure for both
  assert.match(feesNote(), /from 2012 to 2025: near 5% a year each/);
  const goal = { id: 1, name: '', target: 1_000_000, years: 10, saved: 0 };
  assert.equal(plan({ ...goal, kind: 'education' }, 'moderate').cost, plan({ ...goal, kind: 'other' }, 'moderate').cost);
});
