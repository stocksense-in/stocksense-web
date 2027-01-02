// node --test lib/fundWords.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { enoughFund, fundDescription, fundFacts, fundParts, fundTitle, type FundFacts } from './fundWords.ts';
import { categoryNote, lockIn } from './mf.ts';

const median = { return_1y: 6, return_3y: 11.4, return_5y: 12.22, rolling_3y_beat_pct: 55, volatility: 14, max_drawdown: -25.8 };
const PPFAS: FundFacts = {
  code: 122639, name: 'Parag Parikh Flexi Cap Fund', amc: 'PPFAS Mutual Fund', category: 'Flexi Cap', tracks: null, nav_date: '2026-12-23', launched: '2013-05-13', history_from: '2016-12-23',
  return_3y: 11.44, return_5y: 12.47, rolling_3y_beat_pct: 98.6, rolling_3y_periods: 367, max_drawdown: -27.32, similar_drawdown: -32.92, drawdown_peak: '2020-02-20', drawdown_trough: '2020-04-03',
  category_median: median, category_funds: 46, regular: { code: 122640, isin: null, nav: 87, nav_date: '2026-12-23', gap_1y: 0.6, gap_3y: 0.7, gap_5y: 0.85 } as FundFacts['regular'],
};
const note = categoryNote('Flexi Cap');
const said = (f: FundFacts, id: string) => fundParts(f, categoryNote(f.category), lockIn(f.category)).find(p => p.id === id)?.text.join(' ') ?? '';

test('a fund in plain words, each figure with its dates', () => {
  assert.match(said(PPFAS, 'kind'), /run by PPFAS Mutual Fund and opened in May 2013\. AMFI lists it under Flexi Cap\. A manager picks companies of any size\.$/);
  assert.match(said(PPFAS, 'record'), /^Over the five years to 23 December 2026 it returned 12\.5% a year\. The middle Flexi Cap fund returned 12\.2% a year\. .* in 99% of them\./);
  assert.match(said(PPFAS, 'fall'), /^At worst it lost 27% from a high point to the next low, between February 2020 and April 2020, by each week’s last value\. The middle fund of its kind fell 33%/);
  assert.match(said(PPFAS, 'fall'), /worth about ₹7,270 at the low/);
  assert.match(said(PPFAS, 'cost'), /gave 0\.85% a year less over five years/);
  assert.match(fundTitle(PPFAS), /^Parag Parikh Flexi Cap Fund: its record/);
  assert.ok(fundDescription(PPFAS, note).length <= 220);
});

test('an index fund is compared on cost, and gold follows gold', () => {
  const index = { ...PPFAS, name: 'X Nifty 50 Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' };
  assert.match(said(index, 'kind'), /It copies the NIFTY 50/);
  assert.doesNotMatch(said(index, 'record'), /middle/);
  assert.match(said(index, 'record'), /mainly on cost/);
  assert.match(said({ ...index, tracks: 'Gold' }, 'kind'), /follows the price of gold/);
});

test('a young fund says less, and a loss is a loss', () => {
  const young = { ...PPFAS, launched: '2025-01-01', return_5y: null, return_3y: null, rolling_3y_beat_pct: null, history_from: '2025-01-01', max_drawdown: -4.2 };
  assert.equal(said(young, 'record'), '');
  assert.equal(enoughFund(young), false);
  assert.match(said(young, 'fall'), /lost 4\.2% .* hasn’t been through one like that/);
  assert.match(said({ ...PPFAS, return_5y: -3 }, 'record'), /it lost 3% a year/);
  assert.equal(said({ ...PPFAS, max_drawdown: 0 }, 'fall'), '');
});

test('an old name is left out of the title', () => {
  assert.match(fundTitle({ ...PPFAS, name: 'HSBC Income Plus Arbitrage Active FOF (erstwhile HSBC Managed Solution India - Conservative Plan)' }), /^HSBC Income Plus Arbitrage Active FOF: its record/);
});

test('the picture and the description carry no return', () => {
  assert.deepEqual(fundFacts(PPFAS).map(x => x.value), ['Flexi Cap', 'May 2013', '27%']);
  assert.doesNotMatch(fundDescription(PPFAS, note) + JSON.stringify(fundFacts(PPFAS)), /12\.5|11\.4|return/);
});

test('a fund that changed house says so, and isn’t called new', () => {
  const moved = { ...PPFAS, name: 'HSBC Small Cap Fund', launched: '2014-05-12', moved: { was: 'L&T Emerging Businesses Fund', amc: 'L&T Mutual Fund', on: '2022-12-02' } };
  assert.match(said(moved, 'kind'), /Until December 2022 it was L&T Emerging Businesses Fund, run by L&T Mutual Fund/);
  assert.match(said({ ...PPFAS, launched: '2000-10-03', history_from: '2022-01-07' }, 'fall'), /only from January 2022/);
});

test('a gain that came once is said beside the return, and a mixed category is compared by kin', () => {
  const credit = { ...PPFAS, category: 'Credit Risk', return_5y: 28.04, one_off: { date: '2022-04-08', pct: 122.3, count: 1, return_1y: null, return_3y: null, return_5y: 5.76 } };
  assert.match(said(credit, 'record'), /returned 28% a year.*5\.8% a year, not 28\.0%/);
  assert.match(said({ ...PPFAS, category: 'Sectoral/Thematic', kin: 'Technology' }, 'record'), /The middle one of technology funds returned 12\.2% a year/);
  assert.doesNotMatch(said({ ...PPFAS, regular: null }, 'cost'), /so it gives a little less\.$(?<!If a fund.*)/);
});
