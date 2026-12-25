// node --test lib/held.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { held, inStep, lengthsFor, mySip, openingLength, outOf, readSip, startMonths, stepWords, together } from './held.ts';
import type { NavPoint } from './mf.ts';

const DAY = 86_400_000;
/** Weekly NAVs from a Friday: `nav` gets the week's number. */
const weekly = (weeks: number, nav: (i: number) => number, from = '2016-12-30'): NavPoint[] =>
  Array.from({ length: weeks }, (_, i) => ({ date: new Date(Date.parse(`${from}T00:00:00Z`) + i * 7 * DAY).toISOString().slice(0, 10), nav: nav(i) }));
const steady = (yearly: number) => (i: number) => 10 * (1 + yearly) ** ((i * 7) / 365.25);
const near = (a: number | null, b: number, by = 0.01) => assert.ok(a !== null && Math.abs(a - b) <= by, `${a} is not ${b}`);
const beside = (points: NavPoint[], from = 0) => ({ values: points.map((p, i) => (i < from ? null : p.nav)) });

test('a steady fund gives the same yearly figure for every stretch, once or monthly', () => {
  const points = weekly(420, steady(0.12));
  for (const how of ['once', 'monthly'] as const) {
    const h = held(points, how, 3)!;
    near(h.worst.yearly, 12); near(h.best.yearly, 12); near(h.middle.yearly, 12);
    assert.equal(h.lost, 0);
  }
  const once = held(points, 'once', 3)!, monthly = held(points, 'monthly', 3)!;
  near(once.worst.worth, 1.12 ** 3, 0.01);
  assert.ok(monthly.worst.worth < once.worst.worth); // later payments had less time
  assert.ok(once.list.length > 250 && monthly.list.length > 55 && monthly.list.length < 70);
  assert.equal(once.separate, 2); // 8 years hold two separate stretches of 3
  assert.equal(held(weekly(521, steady(0.12)), 'once', 5)!.separate, 2); // ten years less a few days still hold two of 5
});

test('each stretch ends the asked number of years after it starts', () => {
  const h = held(weekly(420, steady(0.1)), 'once', 5)!;
  for (const s of h.list) {
    const years = (Date.parse(s.end) - Date.parse(s.start)) / DAY / 365.25;
    assert.ok(years > 4.99 && years < 5.03, `${s.start} to ${s.end}`);
  }
  assert.equal(h.list[0].start, '2016-12-30');
});

test('a crash shows in the worst start, the losses and the low on the way', () => {
  // flat at 100, down to 60 for ten weeks from week 150, then 90
  const points = weekly(420, i => (i < 150 ? 100 : i < 160 ? 60 : 90));
  const h = held(points, 'once', 1)!;
  near(h.worst.worth, 0.6, 1e-9);
  near(h.best.worth, 1.5, 1e-9);
  near(h.lowest.low, -40, 1e-9);
  assert.equal(h.lowest.lowDate, points[150].date);
  assert.ok(h.lost > 40 && h.lost < h.list.length);

  const sip = held(points, 'monthly', 3)!;
  near(sip.lowest.low, -40, 1e-9);
  assert.ok(sip.lowest.lowPaid >= 12 && sip.lowest.lowPaid <= 36);
  assert.ok(sip.worst.worth < 1 && sip.best.worth >= 1);
});

test('the start is only compared where the average existed too', () => {
  const points = weekly(420, steady(0.12)), slow = weekly(420, steady(0.08)), fast = weekly(420, steady(0.15));
  const h = held(points, 'once', 3, beside(slow, 100), beside(fast))!;
  assert.equal(h.list[0].average, null);
  near(h.list.at(-1)!.average, 8);
  assert.deepEqual(h.average, { ahead: h.list.length - 100, of: h.list.length - 100 });
  assert.deepEqual(h.nifty, { ahead: 0, of: h.list.length });
  assert.equal(held(points, 'monthly', 3, beside(slow))!.average!.ahead, held(points, 'monthly', 3)!.list.length);
  assert.equal(held(points, 'once', 3)!.average, null);
  // the middle row is one with something beside it, when that is as good as the middle
  assert.notEqual(h.middle.average, null);
});

test('a short history offers only the lengths it can speak to', () => {
  assert.deepEqual(lengthsFor(weekly(523, steady(0.1))), [1, 3, 5, 7]);
  assert.deepEqual(lengthsFor(weekly(230, steady(0.1))), [1, 3]);
  assert.deepEqual(lengthsFor(weekly(60, steady(0.1))), []);
  assert.deepEqual(lengthsFor([]), []);
  assert.equal(held(weekly(230, steady(0.1)), 'once', 5), null);
  assert.equal(openingLength(weekly(523, steady(0.1)), 5), 5);
  assert.equal(openingLength(weekly(230, steady(0.1)), 5), 3);
  assert.equal(openingLength(weekly(60, steady(0.1)), 5), null);
});

test('counts read as words at both ends', () => {
  assert.equal(outOf(0, 262), 'none of the 262');
  assert.equal(outOf(262, 262), 'all 262');
  assert.equal(outOf(3, 262), '3 of the 262');
});

test('your own SIP: what went in, what it is worth, and the same payments elsewhere', () => {
  const points = weekly(420, steady(0.12)), slow = weekly(420, steady(0.08));
  const s = mySip(points, 5000, '2020-01', beside(slow), null)!;
  assert.equal(s.from.slice(0, 7), '2020-01');
  assert.equal(s.put, s.paid * 5000);
  near(s.fund.yearly, 12); near(s.average!.yearly, 8);
  assert.ok(s.fund.worth > s.average!.worth && s.average!.worth > s.put);
  assert.equal(s.nifty, null);
  // before the average starts there is nothing fair to compare with
  assert.equal(mySip(points, 5000, '2017-03', beside(slow, 100))!.average, null);
  assert.equal(mySip(points, 5000, '2010-01'), null);
  assert.equal(mySip(points, 0, '2020-01'), null);
});

test('a new SIP has no yearly figure, and the choice of months stays inside the history', () => {
  const points = weekly(420, steady(0.12)), list = startMonths(points);
  assert.equal(list.at(-1), '2016-12');
  assert.ok(list[0] < points.at(-1)!.date.slice(0, 7));
  const s = mySip(points, 1000, list[3])!;
  assert.equal(s.paid, 5);
  assert.equal(s.fund.yearly, null);
  assert.match(readSip(s, 'Flexi Cap funds', 5).join(' '), /Under a year/);
});

test('a SIP that is down is read against the market before the fund', () => {
  const s = { from: '2024-01-05', to: '2026-12-25', paid: 36, put: 36_000, fund: { worth: 33_000, yearly: -5.6 }, average: { worth: 34_000, yearly: -3.7 }, nifty: null };
  const both = readSip(s, 'Small Cap funds', 5);
  assert.match(both[0], /so would the same SIP in the average of Small Cap funds/);
  assert.match(both[1], /1\.9 points a year behind the average of Small Cap funds/);
  assert.match(both[2], /3 years of payments\. .* about 5 years/);
  assert.match(readSip({ ...s, average: { worth: 40_000, yearly: 7 } }, 'Small Cap funds', 5)[0], /closer look/);
  assert.deepEqual(readSip({ ...s, average: null, paid: 60, fund: { worth: 60_000, yearly: 9 } }, 'x', 5), []);
  assert.match(readSip({ ...s, paid: 60, fund: { worth: 60_000, yearly: 9 }, average: { worth: 59_900, yearly: 8.8 } }, 'Small Cap funds', 5)[0], /about the same/);
});

test('funds side by side use only the dates they share', () => {
  const old = weekly(420, steady(0.12)), young = weekly(120, steady(0.2), old[300].date);
  const t = together([old, young], null)!;
  assert.equal(t.dates[0], young[0].date);
  assert.equal(t.values[0][0], 1);
  near(t.sides[0].yearly, 12); near(t.sides[1].yearly, 20);
  assert.equal(t.sides[0].fall, 0);
  assert.equal(t.sides[0].low3, null); // 2.3 years can't show any 3
  const three = together([old, young], 3)!;
  assert.equal(three.whole, false); // asked for three years, they share less
  assert.equal(three.dates.length, t.dates.length);
  const one = together([old, young], 1)!;
  assert.equal(one.whole, true);
  near(one.years, 1, 0.03);
  assert.equal(together([old, weekly(5, () => 1, '2030-01-04')], null), null);
});

test('a fall is measured inside the shared dates, with its own dates', () => {
  const a = weekly(260, i => (i < 50 ? 100 : i < 60 ? 70 : 110)), b = weekly(260, steady(0.05));
  const t = together([a, b], null)!;
  near(t.sides[0].fall, -30, 1e-9);
  assert.equal(t.sides[0].fallTo, a[50].date);
  near(together([a, b], 1)!.sides[0].fall, 0, 1e-9); // the last year has none
});

test('two funds that hold the same things move in step; a flat one says nothing', () => {
  const wave = (k: number) => (i: number) => 100 * Math.exp(k * Math.sin(i * 1.7) * 0.02);
  const v = (f: (i: number) => number, n = 200) => weekly(n, f).map(p => p.nav);
  near(inStep(v(wave(1)), v(wave(1.3))), 1, 1e-6);
  near(inStep(v(wave(1)), v(wave(-1))), -1, 1e-6);
  assert.equal(inStep(v(wave(1)), v(() => 5)), null);
  assert.equal(inStep(v(wave(1), 90), v(wave(1), 90)), null);
  assert.match(stepWords(0.98), /almost in step/);
  assert.match(stepWords(0.1), /on their own/);
});
