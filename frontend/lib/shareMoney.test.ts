// What of someone's money is for companies they pick, and that every page says the same: node --test lib/shareMoney.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inCompanies, SPLIT_RULES } from './goals.ts';
import { splitMoney, stockRhythm, yearsFor } from './invest.ts';
import { HORIZONS, MIN_POSITION, RISKS, sizing, startProfile, type Horizon, type Risk } from './profile.ts';
import { shareMoney, shareWords, type ShareRules } from './shareMoney.ts';

const R: ShareRules = { inCompanies, yearsFor, stockRhythm, sizing };
const who = (horizon: Horizon = '5y', risk: Risk = 'moderate') => ({ ...startProfile(), horizon, risk });
const of = (capital: number | null, budget: number | null = null, p = who()) => shareMoney(p, capital, budget, R);

test('the part for companies is the one in the plan for the same money, once and each month', () => {
  for (const { id } of HORIZONS) for (const risk of RISKS) for (const amount of [500, 5_000, 50_000, 182_000, 300_000, 1_000_000, 5_000_000]) for (const mode of ['once', 'monthly'] as const) {
    const plan = splitMoney({ amount, mode, years: yearsFor(id), risk }, SPLIT_RULES).slices.filter(s => s.asset === 'stocks').reduce((a, s) => a + s.amount, 0);
    const m = of(mode === 'once' ? amount : null, mode === 'monthly' ? amount : null, who(id, risk))!;
    assert.equal(m.rupees, plan, `${amount} ${mode} ${id} ${risk}`);
    assert.equal(m.why === null, plan > 0);
    if (plan > 0) assert.ok(m.perStock >= MIN_POSITION && (mode === 'monthly' || m.perStock * m.holdings <= plan));
  }
});

test('₹3 lakh is ₹33,000 in three companies, not ₹30,000 in each of ten', () => {
  const m = of(300_000)!;
  assert.deepEqual([m.rupees, m.holdings, m.perStock], [33_000, 3, 11_000]);
  assert.equal(shareWords(m, '5y'), 'Of ₹3,00,000, a plan puts about ₹33,000 in companies you pick: 3 companies, about ₹11,000 in each. The rest goes into funds.');
});

test('a monthly amount counts when nothing else is known, and no amount at all says nothing', () => {
  assert.equal(of(null), null);
  const m = of(null, 500)!;
  assert.deepEqual([m.of, m.monthly, m.why], [500, true, 'size']);
  assert.match(shareWords(m, '5y'), /^₹500 a month is too little .* from about ₹\d+,000 a month\.$/);
  assert.equal(of(300_000, 500)!.monthly, false);
  const big = of(null, 40_000)!;
  assert.match(shareWords(big, '5y'), /one company every \d months|one company a month/);
});

test('from the amount it names, a plan does hold companies', () => {
  for (const monthly of [false, true]) {
    const { from } = (monthly ? of(null, 500) : of(5_000))!;
    assert.ok(from && (monthly ? of(null, from) : of(from))!.rupees > 0 && (monthly ? of(null, from - 1_000) : of(from - 1_000))!.rupees === 0);
  }
});

test('each other reason has its own words', () => {
  assert.match(shareWords(of(300_000, null, who('3y'))!, '3y'), /within three years.*out of shares/);
  assert.match(shareWords(of(300_000, null, who('5y', 'conservative'))!, '5y'), /You’d sell in a fall/);
});
