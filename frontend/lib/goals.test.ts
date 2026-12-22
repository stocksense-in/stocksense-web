// node --test lib/goals.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addGoal, aimFor, categories, directShare, emptyState, fundInOrder, futureCost, futureValue, MAX_GOALS, mix, mixRate,
  monthlySip, parse, plan, removeGoal, savePlan, sipNeeded, updateGoal,
} from './goals.ts';

const close = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('a ₹10,000 SIP for 10 years at 12% a year', () => {
  // monthly rate (1.12)^(1/12)-1, paid at the start of each month: about ₹22.4 lakh
  close(futureValue(10_000, 10, 0.12), 2_240_359, 1); // (1.12^10 - 1) / i * (1 + i) * 10,000, i = 1.12^(1/12) - 1
  close(futureValue(0, 10, 0.12, 100_000), 310_585, 1);
  assert.equal(futureValue(1_000, 2, 0), 24_000);
});

test('the SIP needed is the inverse of the future value', () => {
  const sip = sipNeeded(2_000_000, 7, 0.09, 200_000);
  close(futureValue(sip, 7, 0.09, 200_000), 2_000_000, 0.5);
  assert.equal(sipNeeded(100_000, 5, 0.08, 500_000), 0); // what's saved already covers it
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

test('a plan: lower returns need a bigger SIP', () => {
  const s = addGoal(emptyState(), 'house');
  const p = plan(s.goals[0], 'moderate');
  assert.ok(p.cost > s.goals[0].target);
  assert.ok(p.sipIfLower > p.sip && p.sip > 0);
  close(futureValue(p.sip, 7, p.rate), p.cost, 1);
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

test('a monthly amount is rounded to ₹100 and never disappears', () => {
  assert.deepEqual([0, 12, 22_449, 22_450].map(monthlySip), [0, 100, 22_400, 22_500]);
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

test('keeping a plan updates the emergency fund already there, keeps a budget already set, and says when goals are full', () => {
  const before = { ...addGoal(emptyState(), 'emergency'), monthlyBudget: 9_000 };
  const kept = savePlan(before, { emergency: { target: 180_000, saved: 60_000, years: 3 }, invested: { target: 50_000, saved: 40_000, years: 7 }, budget: 5_000 })!;
  assert.deepEqual(kept.state.goals.map(g => [g.kind, g.target, g.saved, g.years]), [['emergency', 180_000, 60_000, 1], ['wealth', 50_000, 40_000, 7]]);
  assert.equal(kept.id, 2);
  assert.equal(kept.state.monthlyBudget, 9_000);
  let full = emptyState();
  for (let i = 0; i < MAX_GOALS; i++) full = addGoal(full, 'car');
  assert.equal(savePlan(full, { invested: { target: 1, saved: 1, years: 1 } }), null);
});
