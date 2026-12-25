// node --test lib/spending.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PLANNER as P } from './goals.ts';
import { LASTS, payFrom, spending } from './spending.ts';

test('the money runs out exactly at the end when returns are as planned', () => {
  for (const [bad, rate] of [[false, 0.07], [true, 0.05]] as const) {
    const s = spending(20, null, bad, P);
    let left = 1;
    for (let k = 0; k < 240; k++) {
      // In the bad case money for the first two years is a little worse off (2.5 points for a year), so a pool at 5% ends just above nothing.
      left = (left - s.pay * 1.06 ** (k / 12)) * (1 + rate) ** (1 / 12);
    }
    assert.ok(Math.abs(left) < (bad ? 0.002 : 1e-9), `${left}`);
  }
});

test('the same figures as the study: ₹1 crore over 25 years', () => {
  // The table "Spending ₹1 crore" of ml/reports/bad-case-2026-12.md
  assert.equal(Math.round(spending(25, null, false, P).pay * 1e7), 37_384);
  assert.equal(Math.round(spending(25, null, true, P).pay * 1e7), 29_545);
  const mid = spending(25, 'moderate', false, P);
  assert.equal(Math.round(mid.pay * 1e7), 45_542);
  assert.equal(Math.round(spending(25, 'moderate', true, P).pay * 1e7), 36_643);
  assert.equal(Math.round(mid.mix.equity * 100), 53);
});

test('longer means less a month, and a bad case always pays less', () => {
  for (const risk of [null, 'conservative', 'moderate', 'aggressive'] as const) {
    const pays = LASTS.map(y => spending(y, risk, false, P).pay);
    assert.ok(pays.every((v, i) => i === 0 || v < pays[i - 1]));
    LASTS.forEach((y, i) => assert.ok(spending(y, risk, true, P).pay < pays[i]));
  }
});

test('money for the next three years is never in shares, and the parts add up', () => {
  assert.deepEqual(spending(3, 'aggressive', false, P).mix, { equity: 0, debt: spending(3, 'aggressive', false, P).mix.debt, gold: 0 });
  const s = spending(30, 'aggressive', false, P);
  assert.ok(Math.abs(s.mix.equity + s.mix.debt + s.mix.gold - 1) < 1e-9);
  assert.ok(s.soon > 0.08 && s.soon < 0.17 && s.mix.equity <= 0.85 * (1 - s.soon));
});

test('amounts are given to three figures', () => {
  const s = { pay: 0.0037384, mix: { equity: 0, debt: 1, gold: 0 }, soon: 0 };
  assert.equal(payFrom(15_000_000, s), 56_100);
  assert.equal(payFrom(0, s), 0);
});
