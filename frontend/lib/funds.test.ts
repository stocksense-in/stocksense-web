// node --test lib/funds.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FUND_QUERIES, type Fund, pickFunds, rule } from './funds.ts';
import { categories } from './goals.ts';

const fund = (code: number, over: Partial<Fund> = {}): Fund => ({
  code, name: `Fund ${code}`, amc: 'AMC', category: 'Flexi Cap', tracks: null, age_years: 8, min_investment: 500,
  return_1y: 10, return_3y: 14, return_5y: 15, rolling_3y_beat_pct: 60, rolling_3y_periods: 200,
  volatility: 15, max_drawdown: -30, ...over,
});

test('every kind of fund the planner can suggest has a query', () => {
  const names = new Set<string>();
  for (const y of [0.5, 2, 4, 6, 10]) {
    for (const r of ['conservative', 'moderate', 'aggressive'] as const) {
      const c = categories(y, r);
      [...c.equity, ...c.debt, ...c.gold].forEach(x => names.add(x.name));
    }
  }
  for (const n of names) assert.ok(FUND_QUERIES[n], `no query for ${n}`);
});

test('managed funds: enough history and periods, then consistency, then 5-year return', () => {
  const q = FUND_QUERIES['Flexi Cap Fund'];
  const picks = pickFunds([
    fund(1, { rolling_3y_beat_pct: 70, return_5y: 12 }),
    fund(2, { rolling_3y_beat_pct: 70, return_5y: 18 }),
    fund(3, { rolling_3y_beat_pct: 100, rolling_3y_periods: 20 }), // too few periods
    fund(4, { rolling_3y_beat_pct: 100, age_years: 3.9 }),          // too young
    fund(5, { rolling_3y_beat_pct: 40 }),
    fund(6, { rolling_3y_beat_pct: 55 }),
  ], q);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 1, 6]);
  assert.match(picks[0].reason, /Beat the typical Flexi Cap fund in 70% of 3-year periods; 14\.0% a year over 3 years, worst fall -30%/);
});

test('index trackers: highest 3-year return first, because they hold the same index', () => {
  const q = FUND_QUERIES['Index Fund (NIFTY 50)'];
  const picks = pickFunds([
    fund(1, { tracks: 'NIFTY 50', return_3y: 10.1, rolling_3y_beat_pct: 0 }),
    fund(2, { tracks: 'NIFTY 50', return_3y: 10.3, rolling_3y_beat_pct: 0 }),
    fund(3, { tracks: 'NIFTY 50', return_3y: 12, age_years: 2 }),
  ], q);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 1]);
  assert.match(picks[0].reason, /among the best of 2 funds tracking NIFTY 50/);
});

test('debt funds: consistency, then the steadiest', () => {
  const picks = pickFunds([
    fund(1, { rolling_3y_beat_pct: 80, volatility: 0.9 }),
    fund(2, { rolling_3y_beat_pct: 80, volatility: 0.3 }),
  ], FUND_QUERIES['Liquid Fund']);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 1]);
  assert.match(picks[0].reason, /swings 0\.3% a year/);
  const tied = pickFunds([fund(1, { rolling_3y_beat_pct: 100, volatility: 0.2, return_3y: 6.9 }),
    fund(2, { rolling_3y_beat_pct: 100, volatility: 0.2, return_3y: 7.0 })], FUND_QUERIES['Liquid Fund']);
  assert.deepEqual(tied.map(p => p.fund.code), [2, 1]); // a full tie falls to the 3-year return
  assert.match(rule(FUND_QUERIES['Liquid Fund']), /steadiest/);
  assert.match(rule(FUND_QUERIES['Index Fund (NIFTY 50)']), /mostly cost/);
});
