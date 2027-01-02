// node --test lib/funds.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dropOut, FUND_QUERIES, type Fund, maxFallOf, nextInLine, overMinimum, pickFunds, picksFor, recordAge, rule } from './funds.ts';
import { categories } from './goals.ts';

const fund = (code: number, over: Partial<Fund> = {}): Fund => ({
  code, name: `Fund ${code}`, amc: 'AMC', category: 'Flexi Cap', tracks: null, age_years: 8, min_investment: 500,
  return_1y: 10, return_3y: 14, return_5y: 15, rolling_3y_beat_pct: 60, rolling_3y_periods: 200,
  volatility: 15, max_drawdown: -30, ...over,
});

const calm = (f: Fund): Fund => ({ ...f, max_drawdown: 0 }); // a bond fund that never fell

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

test('managed share funds: enough history and periods, then the longest record, then the smallest swings, never the highest return', () => {
  const q = FUND_QUERIES['Flexi Cap Fund'];
  const picks = pickFunds([
    fund(1, { rolling_3y_periods: 366, volatility: 12, return_5y: 12 }),
    fund(2, { rolling_3y_periods: 368, volatility: 14, return_5y: 18, rolling_3y_beat_pct: 95 }), // as long a record in whole years, swings more
    fund(3, { rolling_3y_beat_pct: 100, rolling_3y_periods: 20 }), // too few periods
    fund(4, { rolling_3y_beat_pct: 100, age_years: 3.9 }),          // too young
    fund(5, { rolling_3y_beat_pct: 40 }),                           // behind the median more often than not
    fund(6, { rolling_3y_periods: 58, volatility: 9, rolling_3y_beat_pct: 100, return_5y: 40 }), // ahead in every period, but of four years
  ], q);
  assert.deepEqual(picks.map(p => p.fund.code), [1, 2, 6]);
  assert.equal(picks[0].reason, '10 years in our data and swings of 12% a year: among the longest records and smallest swings of the 3 Flexi Cap funds that pass. Its worst fall was 30%');
  assert.match(rule(q), /We don’t put the highest returns first/);
  assert.ok(!/(return|a year over)/.test(picks.map(p => p.reason).join()));
});

test('every kind of fund says what could go wrong with it', () => {
  for (const [name, q] of Object.entries(FUND_QUERIES)) assert.ok(q.wrong.length > 30 && q.wrong.length < 170 && q.wrong.endsWith('.'), name);
});

test('index trackers: highest 3-year return first, because they hold the same index', () => {
  const q = FUND_QUERIES['Index Fund (NIFTY 50)'];
  const picks = pickFunds([
    fund(1, { tracks: 'NIFTY 50', return_3y: 10.1, rolling_3y_beat_pct: 0 }),
    fund(2, { tracks: 'NIFTY 50', return_3y: 10.3, rolling_3y_beat_pct: 0 }),
    fund(3, { tracks: 'NIFTY 50', return_3y: 12, age_years: 2 }),
  ], q);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 1]);
  assert.match(picks[0].reason, /among the highest of 2 funds tracking NIFTY 50/);
});

test('debt funds: consistency, then the steadiest', () => {
  const picks = pickFunds([
    fund(1, { rolling_3y_beat_pct: 80, volatility: 0.9 }),
    fund(2, { rolling_3y_beat_pct: 80, volatility: 0.3 }),
  ].map(calm), FUND_QUERIES['Liquid Fund']);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 1]);
  assert.match(picks[0].reason, /swings 0\.3% a year/);
  const tied = pickFunds([fund(1, { rolling_3y_beat_pct: 100, volatility: 0.2, return_3y: 6.9 }),
    fund(2, { rolling_3y_beat_pct: 100, volatility: 0.2, return_3y: 7.0 })].map(calm), FUND_QUERIES['Liquid Fund']);
  assert.deepEqual(tied.map(p => p.fund.code), [2, 1]); // a full tie falls to the 3-year return
  assert.match(rule(FUND_QUERIES['Liquid Fund']), /steadiest/);
  assert.match(rule(FUND_QUERIES['Index Fund (NIFTY 50)']), /mostly cost/);
});

test('funds that ask for more than the amount are left out, however far down the list the ones that fit are', () => {
  const q = FUND_QUERIES['Small Cap Fund'];
  const dear = [12, 13, 14, 15].map((volatility, i) => fund(i + 1, { volatility, min_investment: 5_000 }));
  const all = [...dear, fund(5, { volatility: 16, min_investment: 100 }), fund(6, { volatility: 17, min_investment: null }), fund(7, { rolling_3y_beat_pct: 40, min_investment: 100 })];
  const small = picksFor(all, q, 1_000);
  assert.deepEqual(small.picks.map(p => p.fund.code), [5, 6]); // a minimum that isn't known doesn't leave a fund out
  assert.equal(small.dearer, 4);
  assert.equal(small.picks[0].next, null); // a fund that asks for more isn't next in line
  assert.deepEqual(picksFor(all, q, 5_000), { picks: pickFunds(all, q), dearer: 0 });
  assert.deepEqual(picksFor(all, q), { picks: pickFunds(all, q), dearer: 0 }); // no amount, nothing left out
  // Nothing takes so little: the ones that ask for the least, for the page to say how much that is.
  const least = picksFor([...dear, fund(8, { rolling_3y_beat_pct: 51, min_investment: 2_000 })], q, 1_000);
  assert.deepEqual([least.picks.map(p => p.fund.code), least.dearer], [[8], 4]);
  assert.deepEqual([overMinimum(dear[0], 4_999), overMinimum(dear[0], 5_000), overMinimum(fund(1, { min_investment: null }), 1)], [5_000, null, null]);
});

test('a count of trackers says when it leaves some out', () => {
  const q = FUND_QUERIES['Index Fund (NIFTY 50)'];
  const all = [fund(1, { return_3y: 12, min_investment: 5_000 }), fund(2, { return_3y: 11, min_investment: 100 })];
  assert.match(picksFor(all, q, 1_000).picks[0].reason, /the highest of 1 funds tracking NIFTY 50 that take this amount;/);
  assert.match(picksFor(all, q, 9_000).picks[0].reason, /the highest of 2 funds tracking NIFTY 50;/);
});

test('managed and debt funds must beat their category median in more than half of the periods', () => {
  const q = FUND_QUERIES['Mid Cap Fund'];
  const picks = pickFunds([fund(1, { rolling_3y_beat_pct: 55 }), fund(2, { rolling_3y_beat_pct: 50 }), fund(3, { rolling_3y_beat_pct: 49 })], q);
  assert.deepEqual(picks.map(p => p.fund.code), [1]);
  // Nothing else passes, so the only thing that would remove it is the half-way line itself.
  assert.equal(picks[0].next, null);
  assert.deepEqual(picks[0].removal, [{
    metric: 'rolling_3y_beat_pct', now: 55, threshold: 50,
    rule: 'it beats the typical Mid Cap fund in half or fewer of its 3-year periods (now 55%)',
  }]);
  assert.match(rule(q), /more than half/);
});

test('what would remove a managed fund: the half-way line, and swinging more than the next one with as long a record', () => {
  const q = FUND_QUERIES['Flexi Cap Fund'];
  const picks = pickFunds([fund(1, { volatility: 12 }), fund(2, { volatility: 13 }), fund(3, { volatility: 14.5 }), fund(4, { volatility: 15 })], q);
  assert.equal(picks[0].next?.code, 4);
  assert.deepEqual(picks[0].removal.map(r => [r.metric, r.now, r.threshold]), [['rolling_3y_beat_pct', 60, 50], ['volatility', 12, 15]]);
  assert.equal(nextInLine(picks[0].next!, q), 'Next in line: Fund 4, 6 years in our data, swings 15% a year.');
  // The next one has a shorter record: it can’t pass on swings, so only the half-way line is left.
  const shorter = pickFunds([fund(1), fund(2), fund(3), fund(4, { rolling_3y_periods: 60, volatility: 5 })], q);
  assert.deepEqual(shorter[0].removal.map(r => r.metric), ['rolling_3y_beat_pct']);
});

test('what would remove a debt fund: consistency, then swings, then 3-year return against the next in line', () => {
  // Liquid funds today: every leader beats the median in all periods, so steadiness separates them.
  const picks = pickFunds([
    fund(1, { rolling_3y_beat_pct: 100, volatility: 0.19, return_3y: 6.95 }),
    fund(2, { rolling_3y_beat_pct: 100, volatility: 0.21, return_3y: 6.96 }),
    fund(3, { rolling_3y_beat_pct: 100, volatility: 0.21, return_3y: 6.96 }),
    fund(4, { rolling_3y_beat_pct: 100, volatility: 0.21, return_3y: 6.94 }),
  ].map(calm), FUND_QUERIES['Liquid Fund']);
  assert.deepEqual(picks.map(p => p.fund.code), [1, 2, 3]);
  assert.deepEqual(picks[0].removal.map(r => r.rule), [
    'it beats the typical Liquid fund in under 100% of its 3-year periods (now 100%)',
    'its swings grow past 0.21% a year (now 0.19%)',
  ]);
  assert.deepEqual(picks[2].removal.map(r => [r.metric, r.now, r.threshold]),
    [['rolling_3y_beat_pct', 100, 100], ['volatility', 0.21, 0.21], ['return_3y', 6.96, 6.94]]);
  assert.equal(dropOut(picks[0], FUND_QUERIES['Liquid Fund']), 'Would drop out if it beats the typical Liquid fund in under 100% '
    + 'of its 3-year periods (now 100%); or if its swings grow past 0.21% a year (now 0.19%). A fall of more than 1% would take it off too.');
  assert.equal(nextInLine(picks[0].next!, FUND_QUERIES['Liquid Fund']),
    'Next in line: Fund 4, ahead of the typical fund in 100% of 3-year periods.');
  // Level with the next fund on every figure: the order between them is the data's, so any slip swaps them.
  const level = pickFunds([fund(1, { rolling_3y_beat_pct: 100, volatility: 0.21, return_3y: 6.96 }),
    fund(2, { rolling_3y_beat_pct: 100, volatility: 0.21, return_3y: 6.96 })].map(calm), FUND_QUERIES['Liquid Fund'], 1);
  assert.equal(level[0].removal.length, 3);
  assert.match(dropOut(level[0], FUND_QUERIES['Liquid Fund']), /any slip: the next fund in line is level with it on every figure/);
});

test('what would remove an index tracker: a 3-year return below the next tracker in line', () => {
  const nifty = (code: number, return_3y: number, age_years = 8) =>
    fund(code, { tracks: 'NIFTY 50', return_3y, age_years, rolling_3y_beat_pct: 0 });
  const q = FUND_QUERIES['Index Fund (NIFTY 50)'];
  const picks = pickFunds([nifty(1, 8.33), nifty(2, 8.32, 12), nifty(3, 8.32), nifty(4, 8.31), nifty(5, 9, 2)], q);
  assert.deepEqual(picks.map(p => p.fund.code), [1, 2, 3]); // 5 is too young; 2 is older than 3
  assert.equal(picks[2].next?.code, 4);
  assert.deepEqual(picks.map(p => p.removal.map(r => [r.metric, r.now, r.threshold])), [
    [['return_3y', 8.33, 8.31]], [['return_3y', 8.32, 8.31]], [['return_3y', 8.32, 8.31]],
  ]);
  assert.equal(picks[2].removal[0].rule, 'its 3-year return falls below 8.31% a year (now 8.32%)');
  assert.equal(nextInLine(picks[2].next!, q), 'Next in line: Fund 4, 8.31% a year over 3 years.');
  // With no other tracker old enough, nothing in today's data would replace one.
  const few = pickFunds([nifty(1, 8.33), nifty(2, 8.32)], q);
  assert.deepEqual(few.map(p => [p.removal.length, p.next]), [[0, null], [0, null]]);
  assert.match(dropOut(few[0], q), /^Nothing in line would replace it/);
});

// ── index trackers by cost (made-up costs: no source is cleared yet) ──────────

const NIFTY = FUND_QUERIES['Index Fund (NIFTY 50)'];
const tracker = (code: number, return_3y: number, expense_ratio?: number | null, over: Partial<Fund> = {}) =>
  fund(code, { tracks: 'NIFTY 50', return_3y, rolling_3y_beat_pct: 0, expense_ratio, ...over });

test('with no costs known, picks and wording are what they were before costs existed', () => {
  const returns = [8.33, 8.32, 8.32, 8.31, 8.4];
  const today = pickFunds(returns.map((r, i) => tracker(i + 1, r)), NIFTY);
  const nulls = pickFunds(returns.map((r, i) => tracker(i + 1, r, null, { expense_ratio_date: null })), NIFTY);
  assert.deepEqual(today.map(p => p.fund.code), [5, 1, 2]);
  for (const picks of [today, nulls]) {
    assert.deepEqual(picks.map(p => p.fund.code), [5, 1, 2]);
    assert.deepEqual(Object.keys(picks[0]).sort(), ['fund', 'next', 'reason', 'removal']);
    assert.equal(picks[0].reason, '8.4% a year over 3 years, among the highest of 5 funds tracking NIFTY 50; trackers differ mainly in cost');
    assert.equal(dropOut(picks[0], NIFTY), 'Would drop out if its 3-year return falls below 8.32% a year (now 8.4%).');
    assert.equal(nextInLine(picks[0].next!, NIFTY), 'Next in line: Fund 3, 8.32% a year over 3 years.');
  }
  assert.equal(rule(NIFTY), 'Funds tracking NIFTY 50 for 3+ years, highest 3-year return first: '
    + 'they hold the same things, so the difference is mostly cost.');
});

test('index trackers with known costs: cheapest first, then the 3-year return', () => {
  const picks = pickFunds([
    tracker(1, 8.4, 0.3), tracker(2, 8.2, 0.1), tracker(3, 8.3, 0.17), tracker(4, 8.35, 0.17),
    tracker(5, 8.9, 0.05, { age_years: 2 }), // cheapest, but too young
  ], NIFTY);
  assert.deepEqual(picks.map(p => p.fund.code), [2, 4, 3]);
  assert.equal(picks[0].reason, 'Costs 0.10% a year, among the lowest of 4 funds tracking NIFTY 50 with a known cost; 8.2% a year over 3 years');
  assert.match(rule(NIFTY, true), /lowest yearly cost first, then the highest 3-year return/);
});

test('what would remove a tracker ranked by cost: costing more than the next in line', () => {
  const picks = pickFunds([tracker(1, 8.2, 0.1), tracker(2, 8.35, 0.17), tracker(3, 8.3, 0.2), tracker(4, 8.25, 0.2)], NIFTY);
  assert.equal(picks[0].next?.code, 4);
  assert.equal(dropOut(picks[0], NIFTY), 'Would drop out if its cost rises above 0.2% a year (now 0.1%).');
  // Level on cost with the next in line, so a slip in the 3-year return would do it too.
  assert.equal(dropOut(picks[2], NIFTY),
    'Would drop out if its cost rises above 0.2% a year (now 0.2%); or if its 3-year return falls below 8.25% a year (now 8.3%).');
  assert.equal(nextInLine(picks[0].next!, NIFTY, true), 'Next in line: Fund 4, costs 0.2% a year.');
});

test('a tracker without a cost comes after those with one, and says so', () => {
  const funds = [tracker(1, 8.2, 0.1), tracker(2, 8.3, 0.2), tracker(3, 8.1, 0.3), tracker(4, 8.25, 0.4), tracker(5, 9)];
  const all = pickFunds(funds, NIFTY, 10);
  assert.deepEqual(all.map(p => p.fund.code), [1, 2, 3, 4, 5]);
  assert.equal(all[4].reason, 'Cost not known, so listed after the funds tracking NIFTY 50 with a known cost; 9.0% a year over 3 years');
  const four = pickFunds(funds, NIFTY, 4);
  assert.deepEqual(four[0].removal, []);
  assert.equal(dropOut(four[0], NIFTY), 'Nothing in line would replace it on cost: the next fund in line has no known cost to compare.');
  assert.equal(nextInLine(four[0].next!, NIFTY, true), 'Next in line: Fund 5, cost not known, 9% a year over 3 years.');
});

test('costs known for too few trackers do not decide the order', () => {
  // One dear fund's cost is known: ranking on it would put that fund first only because it is known.
  const picks = pickFunds([tracker(1, 8.4), tracker(2, 8.3), tracker(3, 8.1, 0.9)], NIFTY);
  assert.deepEqual(picks.map(p => p.fund.code), [1, 2, 3]);
  assert.match(picks[0].reason, /among the highest of 3 funds tracking NIFTY 50/);
});

test('costs do not touch managed and debt funds', () => {
  const funds = (cost: (c: number) => number | null) => [1, 2, 3, 4].map(c => fund(c, { rolling_3y_beat_pct: 60 + c, expense_ratio: cost(c) }));
  for (const kind of ['Flexi Cap Fund', 'Liquid Fund']) {
    const strip = (c: (n: number) => number | null) => pickFunds(funds(c), FUND_QUERIES[kind]).map(p => [p.fund.code, p.reason, p.removal]);
    assert.deepEqual(strip(c => c / 10), strip(() => null));
  }
});

test('a bond fund that once lost a borrower is left out, however often it was ahead since', () => {
  const q = FUND_QUERIES['Short Duration Fund'];
  const lost = fund(1, { category: 'Short Term', max_drawdown: -19.7, rolling_3y_beat_pct: 100 }), steady = fund(2, { category: 'Short Term', max_drawdown: -2, rolling_3y_beat_pct: 70 });
  assert.deepEqual(pickFunds([lost, steady], q).map(p => p.fund.code), [2]);
  assert.match(pickFunds([steady], q)[0].reason, /Its worst fall was 2\.0%$/);
  assert.match(rule(q), /once fell more than 5% are left out/);
  assert.deepEqual(['Liquid Fund', 'Arbitrage Fund', 'Corporate Bond Fund', 'Flexi Cap Fund'].map(k => maxFallOf(FUND_QUERIES[k])), [1, 2, 5, null]);
});

test('a fund is judged on the values we hold, not on the day it opened', () => {
  const old = { age_years: 26.2, history_from: '2023-04-07', nav_date: '2026-12-31' };
  assert.equal(recordAge(old), 3.7);
  assert.equal(recordAge({ age_years: 26.2 }), 26.2);
  assert.equal(pickFunds([fund(1, old)], FUND_QUERIES['Flexi Cap Fund']).length, 0); // under five years of it
});
