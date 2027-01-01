// node --test lib/deposits.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, ASK, asksDeposit, COMPARED, FACTS } from './deposits.ts';
import { mix, RATES } from './goals.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';

test('it is offered where most of the money is in bonds or cash, and not on a plan for shares', () => {
  for (const risk of ['conservative', 'moderate', 'aggressive'] as const) {
    assert.ok(asksDeposit(mix(1, risk)));
    assert.ok(asksDeposit(mix(2, risk)));
    assert.ok(asksDeposit(mix(20, risk, 'emergency')));
    assert.ok(!asksDeposit(mix(10, risk)));
  }
  assert.ok(asksDeposit(mix(4, 'moderate')));
  assert.ok(!asksDeposit(mix(4, 'aggressive'))); // half in shares
  assert.ok(!asksDeposit({ equity: 0.4, gold: 0.1, debt: 0.1 + 0.4 })); // exactly half isn't most
});

test('the tax answer is the rule the tax page works with', () => {
  assert.equal(new Date(rulesOn(TEXT_DAY).debtFrom).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), FACTS.slabSince);
  const tax = COMPARED.find(c => c.q === 'Tax')!;
  assert.ok(tax.fund.includes(FACTS.slabSince) && tax.fund.includes('slab rate'));
  assert.ok(tax.deposit.includes('slab rate'));
});

test('it says a deposit is fine, promises nothing, and quotes no deposit rate', () => {
  const { first, choose, rate } = answer(mix(4, 'moderate'), RATES.debt);
  assert.match(first, /fine choice for many/);
  assert.match(first, /For its steady part/);
  assert.match(answer(mix(1, 'moderate'), RATES.debt).first, /This plan uses/);
  assert.ok(rate.includes(`${Math.round(RATES.debt * 100)}%`));
  const all = [ASK, first, choose, ...COMPARED.flatMap(c => [c.q, c.deposit, c.fund])].join(' ');
  assert.deepEqual(all.match(/[\d.]+%/g), ['65%']); // the only other percentage is what makes a bond fund
  assert.doesNotMatch(all, /\b(best|recommend\w*|guaranteed|risk-free|should buy)\b/i);
});
