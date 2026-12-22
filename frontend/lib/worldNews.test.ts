import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnalogueCell, Exposure } from './api.ts';
import { averageWords, casesWords, eventWhen, mentioned, pickView, plainRule, points, scaleFor, splitSectors } from './worldNews.ts';

const cell = (sector: string, mean: number, notable: boolean, horizon_days = 3): AnalogueCell => ({
  sector, horizon_days, n: 41, mean_excess_pct: mean, median_excess_pct: mean, hit_rate: 14 / 41, ci_low_pct: mean - 0.8, ci_high_pct: mean + 0.8, baseline_pct: 0, notable,
});

test('an event without its own words keeps the study’s label', () => {
  assert.equal(eventWhen({ code: 'crude_spike', label: 'Crude oil spike' }), 'crude oil jumps');
  assert.equal(eventWhen({ code: 'new_one', label: 'Something new' }), 'Something new');
});

test('rules lose their shorthand and keep their thresholds', () => {
  assert.equal(plainRule('Brent up 5% or more in a day'), 'the world price of crude oil (Brent) up 5% or more in a day.');
  assert.equal(plainRule('Share of coverage about sanctions 3σ above its 90-day norm'), 'share of coverage about sanctions far above its average for the last 90 days (by 3 standard deviations).');
  assert.equal(plainRule('US 10-year yield up 0.15 points or more in a day'), 'US 10-year yield up 0.15 points or more in a day.');
  assert.equal(plainRule('The RBI lowers the repo rate. Dates shown are the trading day before each decision: moves are measured from that close, so decision day counts'),
    'the RBI lowers the repo rate. Moves are measured from the close before each decision, so decision day counts.');
});

test('an address opens its event and days; anything else opens the default', () => {
  const events = [{ code: 'a' }, { code: 'b' }];
  assert.deepEqual(pickView(events, [1, 3, 10], 'b', '10'), { event: { code: 'b' }, days: 10 });
  assert.deepEqual(pickView(events, [1, 3, 10], 'zzz', '7'), { event: { code: 'a' }, days: 3 });
  assert.deepEqual(pickView(events, [5, 20], null, null), { event: { code: 'a' }, days: 5 });
  assert.deepEqual(pickView([], [1], null, null), { event: undefined, days: 1 });
});

test('clear sectors come first by size; the rest are kept apart', () => {
  const s = splitSectors([cell('Pharma', 0.4, false), cell('Banks', 0.9, true), cell('Oil', -1.2, true), cell('Autos', 0.1, false), cell('Oil', -3, true, 10)], 3);
  assert.deepEqual(s.clear.map(c => c.sector), ['Oil', 'Banks']);
  assert.deepEqual(s.unclear.map(c => c.sector), ['Autos', 'Pharma']);
});

test('one scale covers every range, and is never narrower than a point', () => {
  assert.equal(scaleFor([cell('Oil', -1.2, true), cell('Banks', 0.9, true)]), 2);
  assert.equal(scaleFor([cell('Banks', 0.1, false)]), 1);
  assert.equal(scaleFor([]), 1);
});

test('averages and cases in words', () => {
  assert.equal(points(-1.24), '−1.2');
  assert.equal(points(0.96), '+1.0');
  assert.equal(points(-0.01), '0.0');
  assert.equal(averageWords(-1.2, 'NIFTY 50'), '1.2 points behind NIFTY 50 on average');
  assert.equal(averageWords(0.04, 'NIFTY 50'), 'level with NIFTY 50 on average');
  assert.equal(casesWords(cell('Oil', -1.2, true)), 'behind in 27 of 41 cases');
  assert.equal(casesWords(cell('Banks', 0.9, true)), 'ahead in 14 of 41 cases');
});

test('sectors by headlines, without those no headline mentions', () => {
  const e = (sector: string, headlines: number): Exposure => ({ sector, headlines, code: null, sensitivity: 1, effect: 'risk', label: 'At risk' });
  assert.deepEqual(mentioned([e('Oil', 6), e('Gold', 0), e('Banks', 9)]).map(x => x.sector), ['Banks', 'Oil']);
});
