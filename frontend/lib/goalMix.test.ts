// node --test lib/goalMix.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bondTax, moveOut, putRight, saleCost } from './goalMix.ts';
import { rulesOn } from './rules.ts';

const RULES = rulesOn('2026-12-22');

const close = (a: number, b: number, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('ordinary movement is left alone', () => {
  assert.equal(putRight({ value: 1_000_000, shares: 740_000, sip: 10_000 }, 0.7), null);
  assert.equal(putRight({ value: 0, shares: 0, sip: 10_000 }, 0.7), null);
});

test('new money puts a mix right without selling', () => {
  // 80% against 70%: ₹1,00,000 over. ₹50,000 a month to bonds closes ₹35,000 of it each month: three months.
  const r = putRight({ value: 1_000_000, shares: 800_000, sip: 50_000 }, 0.7)!;
  assert.deepEqual([r.over, Math.round(r.off), r.months, r.rest], [true, 100_000, 3, 0]);
  assert.ok(800_000 / 1_150_000 <= 0.7 && 800_000 / 1_100_000 > 0.7);
  // After a fall the shares are short, and new money buys them: ₹1,00,000 at 30% a month of ₹50,000.
  const fell = putRight({ value: 1_000_000, shares: 600_000, sip: 50_000 }, 0.7)!;
  assert.deepEqual([fell.over, fell.months], [false, 7]);
  assert.ok((600_000 + 350_000) / 1_350_000 >= 0.7 && (600_000 + 300_000) / 1_300_000 < 0.7);
});

test('when a year of new money isn’t enough, it says what would still have to move', () => {
  const r = putRight({ value: 1_000_000, shares: 800_000, sip: 5_000 }, 0.7)!;
  assert.equal(r.months, null);
  close(r.rest, 100_000 - 12 * 3_500);
  assert.equal(putRight({ value: 1_000_000, shares: 800_000, sip: 0 }, 0.7)!.months, null);
});

test('before a step, new money goes to bonds first and the rest moves in parts that end before it', () => {
  // ₹10 lakh, 35% in shares, going to none in 10 months.
  const m = moveOut({ value: 1_000_000, shares: 350_000, sip: 33_000 }, 0, 10.4, 46)!;
  assert.deepEqual([m.late, m.newMoney, m.total], [false, 10, 350_000]);
  assert.deepEqual(m.parts.map(p => p.after), [0, 2, 4, 6]);
  assert.equal(m.parts.reduce((a, p) => a + p.amount, 0), 350_000);
  // 55% to 35% in 10 months: 330,000 of new money takes the planned part up, so less has to move.
  const half = moveOut({ value: 1_000_000, shares: 550_000, sip: 33_000 }, 0.35, 10, 70)!;
  close(half.total, 550_000 - 0.35 * 1_330_000);
  // Enough new money: nothing to sell.
  assert.deepEqual(moveOut({ value: 100_000, shares: 55_000, sip: 33_000 }, 0.35, 10, 70)!.parts, []);
  assert.equal(moveOut({ value: 1_000_000, shares: 550_000, sip: 0 }, 0.35, 13, 73), null);
});

test('after the step it moves within three months, and at once when the money is needed soon', () => {
  const late = moveOut({ value: 1_000_000, shares: 290_000, sip: 33_000 }, 0, 0, 36)!;
  assert.deepEqual([late.late, late.parts.map(p => [p.after, p.amount])], [true, [[0, 96_700], [1, 96_700], [2, 96_600]]]);
  assert.deepEqual([-0.5, -1, -2, -8].map(m => moveOut({ value: 1_000_000, shares: 290_000, sip: 0 }, 0, m, 30)!.parts.length), [3, 2, 1, 1]);
  assert.equal(moveOut({ value: 1_000_000, shares: 290_000, sip: 0 }, 0, 0, 1.5)!.parts.length, 1);
  assert.equal(moveOut({ value: 1_000_000, shares: 0, sip: 0 }, 0, 0, 10), null);
});

test('what a sale could cost at the most', () => {
  const m = { value: 1_000_000, shares: 500_000, sip: 10_000, put: 700_000 };
  // Gain of ₹3,00,000 all in what is sold; ₹3,00,000 of old units cover it, so all of it is long-term: 1,75,000 at 12.5% and 4% cess.
  const one = saleCost(300_000, m, 0.5, 1, RULES);
  assert.deepEqual([one.gain, one.young, one.load], [300_000, 0, 0]);
  close(one.tax, 175_000 * 0.125 * 1.04);
  close(saleCost(300_000, m, 0.5, 2, RULES).tax, 50_000 * 0.125 * 1.04); // over two tax years
  // Selling all of it reaches the last year's ₹60,000: a 1% load on that, and 20% on its gain.
  const all = saleCost(500_000, m, 0.5, 1, RULES);
  assert.deepEqual([all.young, all.load], [60_000, 600]);
  close(all.tax, (60_000 * 0.2 + (300_000 - 60_000 - 125_000) * 0.125) * 1.04);
  assert.equal(saleCost(300_000, { ...m, put: 1_100_000 }, 0.5, 1, RULES).tax, 0); // no gain after a fall
});

test('tax on bond funds at the end', () => {
  close(bondTax(2_500_000, 2_200_000, 0.3, 0.04), 93_600);
  assert.equal(bondTax(1, 2, 0.3, 0.04), 0);
});
