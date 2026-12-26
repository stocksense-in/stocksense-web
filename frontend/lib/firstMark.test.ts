// The emergency fund's first mark (decision 85): node --test lib/firstMark.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { firstMark, howLong, monthsToFill, RAISE } from './firstMark.ts';
import { fundYears, INFLATION, RATES, SPLIT_RULES } from './goals.ts';
import { EMERGENCY_MONTHS, splitMoney } from './invest.ts';

const rates = { prices: INFLATION, earns: RATES.debt };

test('₹1,000 a month against ₹20,000 of expenses: the first mark is years nearer than the full fund', () => {
  const { slices } = splitMoney({ amount: 1_000, mode: 'monthly', years: 7, risk: 'moderate', emergencyGap: 120_000 }, SPLIT_RULES);
  assert.equal(slices[0].amount, 500);
  const at = firstMark(20_000, 0, slices[0].amount, rates);
  assert.deepEqual([at.need, at.held, at.reached, at.months], [20_000, 0, false, 44]);
  assert.equal(firstMark(20_000, 0, 1_000, rates).months, 21);
  assert.ok(fundYears(120_000, 0, 500, 'moderate')! > 10);
});

test('raising the amount each year brings a slow fund much closer, and never makes it later', () => {
  assert.deepEqual([monthsToFill(120_000, 0, 500, rates), monthsToFill(120_000, 0, 500, rates, RAISE)].map(m => Math.ceil(m! / 12)), [40, 15]);
  assert.equal(monthsToFill(20_000, 0, 5_000, rates, RAISE), monthsToFill(20_000, 0, 5_000, rates), 'the first raise comes after a year');
  assert.notEqual(monthsToFill(180_000, 0, 500, rates, RAISE), null, 'reached although it never is without raises');
});

test('what is set aside counts, and is never rounded up to a month that isn’t there', () => {
  assert.deepEqual(firstMark(20_000, 19_900, 500, rates), { need: 20_000, held: 0.9, reached: false, months: 1 });
  assert.deepEqual(firstMark(20_000, 20_000, 0, rates), { need: 20_000, held: 1, reached: true, months: 0 });
  assert.equal(firstMark(20_000, 50_000, 500, rates).held, 2.5);
  assert.equal(firstMark(20_000, 0, 0, rates).months, null);
  assert.equal(firstMark(30_000, 0, 500, rates).months !== null && fundYears(180_000, 0, 500, 'moderate') === null, true, 'the first mark can be reached where the full fund never is');
});

test('the time in words', () => {
  assert.deepEqual([1, 9, 12, 13, 40, 60, 61, 160].map(howLong), ['1 month', '9 months', '1 year', '1 year 1 month', '3 years 4 months', '5 years', '6 years', '14 years']);
});

test('20,000 random cases: the mark never comes after the full fund, more money never makes it later, and it agrees with the years a goal gets', () => {
  let seed = 85;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 20_000; i++) {
    const spend = 1_000 + Math.floor(random() * 80_000), saved = random() < 0.5 ? 0 : Math.floor(random() * spend * 5), monthly = 100 * (1 + Math.floor(random() * 200));
    const says = `${spend} ${saved} ${monthly}`, mark = firstMark(spend, saved, monthly, rates).months, full = monthsToFill(EMERGENCY_MONTHS * spend, saved, monthly, rates);
    assert.ok(full === null || (mark !== null && mark <= full), says);
    const sooner = firstMark(spend, saved, monthly + 100, rates).months;
    assert.ok(mark === null || (sooner !== null && sooner <= mark), says);
    if (i % 20 === 0) {
      const years = fundYears(EMERGENCY_MONTHS * spend, saved, monthly, 'moderate');
      if (years !== null && full !== null) assert.ok(Math.abs(years - Math.max(1, Math.ceil(full / 12))) <= 1, `${says}: ${years} years, ${full} months`);
    }
  }
});
