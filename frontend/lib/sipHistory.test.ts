// node --test lib/sipHistory.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { SipPeriod } from './api';
import { bins, monthName, scale, shareAtLeast, signed, summary } from './sipHistory.ts';

const w = (start: string, xirr: number, value = 0) => ({ start, xirr, value });

const PERIOD: SipPeriod = {
  years: 5, months: 60, invested: 600_000, count: 118,
  median_xirr: 0.1246, p10_xirr: 0.0621, p90_xirr: 0.1739,
  median_value: 820_819, p10_value: 702_011, p90_value: 926_668,
  worst: w('2015-04', -0.0582, 517_127), best: w('2019-10', 0.2035, 995_876),
  beat_fd: 0.8644, lost: 0.0169, fd_value: 715_984, windows: [],
};

test('month names', () => {
  assert.equal(monthName('2017-04'), 'April 2017');
  assert.equal(monthName('2012-12'), 'December 2012');
  assert.equal(monthName('nonsense'), 'nonsense');
});

test('values scale with the monthly amount', () => {
  assert.equal(scale(820_819, 10_000, 5_000), 410_409.5);
  assert.equal(scale(600_000, 10_000, 10_000), 600_000);
  assert.equal(scale(600_000, 0, 5_000), 0);
});

test('returns fall into 2-point bins, with empty bins kept so the shape is honest', () => {
  const out = bins([w('a', -0.03), w('b', 0.01), w('c', 0.012), w('d', 0.07), w('e', 0.06)]);
  assert.deepEqual(out.map(b => [Math.round(b.lo * 100), b.count]), [[-4, 1], [-2, 0], [0, 2], [2, 0], [4, 0], [6, 2]]);
  assert.equal(out.reduce((a, b) => a + b.count, 0), 5);
  assert.deepEqual(bins([]), []);
});

test('a return exactly on an edge goes in the bin it starts', () => {
  assert.deepEqual(bins([w('a', 0.06), w('b', 0.08)]).map(b => b.count), [1, 1]);
});

test('share that reached a rate', () => {
  assert.equal(shareAtLeast([w('a', 0.05), w('b', 0.11), w('c', 0.15), w('d', 0.12)], 0.11), 0.75);
  assert.equal(shareAtLeast([], 0.11), 0);
});

test('the summary sentence', () => {
  assert.equal(summary(PERIOD, 0.07),
    'Of 118 start months, 86% beat 7% a year and 2% lost money; the worst 5-year SIP started in April 2015 and returned −5.8% a year.');
  assert.match(summary({ ...PERIOD, lost: 0, worst: w('2016-10', 0.0867) }, 0.07), /none lost money; .* returned 8\.7% a year\.$/);
});

test('signed percentages use a real minus', () => {
  assert.equal(signed(-0.1651), '−16.5%');
  assert.equal(signed(0.1256), '12.6%');
});
