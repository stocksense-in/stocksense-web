// node --test lib/mf.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FUND_QUERIES, type Fund, MIN_PERIODS, pickFunds, SHOW } from './funds.ts';
import {
  EMPTY_VIEW, type FundCategory, fmtAge, fmtDate, fromQuery, groupCategories, kindOf, lastYears, listQuery,
  navChange, pages, plannerKind, pts, readConsistency, readDrawdown, readReturn, readVolatility,
  sortBy, toQuery, verdict, yearsBefore,
} from './mf.ts';

const cat = (group: string, category: string, funds = 10): FundCategory => ({
  group, category, funds,
  median: { return_1y: 5, return_3y: 12, return_5y: 13, rolling_3y_beat_pct: 50, volatility: 14, max_drawdown: -30 },
});

const fund = (code: number, over: Partial<Fund> = {}): Fund => ({
  code, name: `Fund ${code}`, amc: 'AMC', category: 'Flexi Cap', tracks: null, age_years: 8, min_investment: 500,
  return_1y: 10, return_3y: 14, return_5y: 15, rolling_3y_beat_pct: 60, rolling_3y_periods: 200,
  volatility: 15, max_drawdown: -30, ...over,
});

test('index funds join the kind they track; everything else outside equity, debt and hybrid is other', () => {
  assert.equal(kindOf({ group: 'Equity', category: 'Flexi Cap' }), 'equity');
  assert.equal(kindOf({ group: 'Hybrid', category: 'Arbitrage' }), 'hybrid');
  assert.equal(kindOf({ group: 'Index Fund', category: 'Index Fund (Equity)' }), 'equity');
  assert.equal(kindOf({ group: 'Index Fund', category: 'Index Fund (Debt)' }), 'debt');
  assert.equal(kindOf({ group: 'Index Fund', category: 'Index Fund (Hybrid)' }), 'hybrid');
  assert.equal(kindOf({ group: 'Fund of Funds', category: 'FoF Domestic' }), 'other');
  assert.equal(kindOf({ group: 'Solution Oriented', category: 'Retirement' }), 'other');
  assert.equal(kindOf({ group: 'Life Cycle', category: 'Life Cycle (10 years)' }), 'other');
});

test('categories group as equity, debt, hybrid, other, index funds last, with fund counts', () => {
  const groups = groupCategories([
    cat('Index Fund', 'Index Fund (Equity)', 281), cat('Equity', 'Small Cap', 37), cat('Equity', 'Flexi Cap', 46),
    cat('Debt', 'Liquid', 45), cat('Fund of Funds', 'FoF Domestic', 160),
  ]);
  assert.deepEqual(groups.map(g => g.kind), ['equity', 'debt', 'other']); // no hybrid categories: left out
  assert.deepEqual(groups[0].categories.map(c => c.category), ['Flexi Cap', 'Small Cap', 'Index Fund (Equity)']);
  assert.equal(groups[0].funds, 364);
  assert.equal(groups[0].label, 'Equity');
});

test('a view round-trips through the address, default parts left out', () => {
  assert.equal(toQuery(EMPTY_VIEW), '');
  const v = { ...EMPTY_VIEW, category: 'Large & Mid Cap', q: '  parag   parikh ', sort: 'volatility' as const, page: 3, code: 122639 };
  const q = toQuery(v);
  assert.equal(q, 'category=Large+%26+Mid+Cap&q=parag+parikh&sort=volatility&page=3&code=122639');
  assert.deepEqual(fromQuery(q), { ...v, q: 'parag parikh' });
  assert.deepEqual(fromQuery(`?${q}`), fromQuery(q));
  // the sort's best-first order is the default, so it isn't written
  assert.equal(toQuery({ ...EMPTY_VIEW, order: 'desc' }), '');
  assert.equal(toQuery({ ...EMPTY_VIEW, order: 'asc' }), 'order=asc');
  assert.equal(toQuery({ ...EMPTY_VIEW, sort: 'volatility', order: 'asc' }), 'sort=volatility');
});

test('an address with junk in it gives a usable view', () => {
  const v = fromQuery('category=<script>&sort=nav&order=up&page=-2&code=abc');
  assert.deepEqual(v, { ...EMPTY_VIEW });
  assert.equal(fromQuery("category=Children's").category, "Children's");
  assert.equal(fromQuery('category=ELSS (Tax Saver)').category, 'ELSS (Tax Saver)');
  assert.equal(fromQuery('category=10-year Constant Maturity Gilt').category, '10-year Constant Maturity Gilt');
  assert.equal(fromQuery('category=Sectoral/Thematic').category, 'Sectoral/Thematic');
  assert.equal(fromQuery(`q=${'a'.repeat(200)}`).q.length, 80);
  assert.equal(fromQuery('page=2000').page, 1);
  assert.equal(fromQuery('code=0').code, undefined);
});

test('the list query always names the order and pages by offset', () => {
  assert.deepEqual(listQuery({ ...EMPTY_VIEW }), { category: undefined, q: undefined, sort: 'return_3y', order: 'desc', limit: 25, offset: 0 });
  assert.deepEqual(listQuery({ ...EMPTY_VIEW, sort: 'volatility', page: 3, category: 'Liquid', q: 'sbi' }),
    { category: 'Liquid', q: 'sbi', sort: 'volatility', order: 'asc', limit: 25, offset: 50 });
  assert.equal(listQuery({ ...EMPTY_VIEW, sort: 'max_drawdown' }).order, 'desc'); // -10 before -40: smallest fall first
  assert.equal(listQuery({ ...EMPTY_VIEW, order: 'asc' }).order, 'asc');
  assert.equal(pages(0), 1);
  assert.equal(pages(46), 2);
  assert.equal(pages(50), 2);
});

test('clicking a column sorts best first, clicking again flips, and both go back to page 1', () => {
  const v = { ...EMPTY_VIEW, page: 4 };
  const byVol = sortBy(v, 'volatility');
  assert.deepEqual([byVol.sort, byVol.order, byVol.page], ['volatility', undefined, 1]);
  const flipped = sortBy(byVol, 'volatility');
  assert.equal(flipped.order, 'desc');
  assert.equal(sortBy(flipped, 'volatility').order, undefined);
  assert.equal(sortBy({ ...v, order: 'asc' }, 'return_5y').order, undefined);
});

test('formatting', () => {
  assert.equal(fmtDate('2026-12-11'), '11 Dec 2026');
  assert.equal(fmtDate(null), '—');
  assert.equal(fmtAge(0.4), 'under a year');
  assert.equal(fmtAge(1), '1 year');
  assert.equal(fmtAge(7.25), '7.2 years');
  assert.equal(fmtAge(13), '13 years');
  assert.equal(pts(2.345), '+2.3 pts');
  assert.equal(pts(-0.04), '0.0 pts');
  assert.equal(pts(-1.25, 1), '-1.3 pts');
});

test('each figure reads against its category', () => {
  assert.equal(readReturn(14, 12, 3).tone, 'good');
  assert.equal(readReturn(12.3, 12, 3).tone, 'fair');   // within a twentieth of the median
  assert.equal(readReturn(10, 12, 3).tone, 'weak');
  assert.equal(readReturn(6.9, 6.8, 1).tone, 'fair');   // at least 0.2 pts: small debt gaps are noise
  assert.match(readReturn(null, 12, 5).text, /Younger than 5 years/);
  assert.equal(readReturn(10, null, 3).tone, null);
  assert.equal(readConsistency(72, 300).tone, 'good');
  assert.match(readConsistency(72, 300).text, /72% of periods \(300 weekly/);
  assert.equal(readConsistency(50, 300).tone, 'fair');
  assert.equal(readConsistency(20, 300).tone, 'weak');
  assert.equal(readConsistency(null, 0).tone, null);
  assert.equal(readVolatility(10, 14).tone, 'good');
  assert.equal(readVolatility(14.5, 14).tone, 'fair');
  assert.equal(readVolatility(18, 14).tone, 'weak');
  assert.equal(readDrawdown(-20, -30).tone, 'good');
  assert.equal(readDrawdown(-31, -30).tone, 'fair');
  assert.equal(readDrawdown(-40, -30).tone, 'weak');
  assert.match(readDrawdown(-12, -30, '2021-06-01').text, /after the 2020 crash/);
  assert.doesNotMatch(readDrawdown(-35, -30, '2016-12-09').text, /2020/);
});

test("a fund maps to the planner's kind by category, and by index for trackers", () => {
  assert.equal(plannerKind({ category: 'Flexi Cap', tracks: null }, FUND_QUERIES)?.kind, 'Flexi Cap Fund');
  assert.equal(plannerKind({ category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }, FUND_QUERIES)?.kind, 'Index Fund (NIFTY 50)');
  assert.equal(plannerKind({ category: 'Index Fund (Equity)', tracks: 'NIFTY Next 50' }, FUND_QUERIES), null);
  assert.equal(plannerKind({ category: 'FoF Domestic', tracks: 'Gold' }, FUND_QUERIES)?.kind, 'Gold ETF / Gold Fund');
  assert.equal(plannerKind({ category: 'Sectoral/Thematic', tracks: null }, FUND_QUERIES), null);
});

test("the planner's verdict comes from pickFunds: listed, passing but not listed, or short of a check", () => {
  const { kind, q } = plannerKind({ category: 'Flexi Cap', tracks: null }, FUND_QUERIES)!;
  const peers = [
    fund(1, { rolling_3y_beat_pct: 90 }), fund(2, { rolling_3y_beat_pct: 80 }), fund(3, { rolling_3y_beat_pct: 70 }),
    fund(4, { rolling_3y_beat_pct: 65 }), fund(5, { age_years: 4 }), fund(6, { rolling_3y_periods: 20 }),
  ];
  const picks = pickFunds(peers, q, peers.length);
  const top = verdict(peers[1], kind, q, picks, SHOW, MIN_PERIODS);
  assert.deepEqual([top.passes, top.rank, top.of, top.listed], [true, 2, 4, true]);
  assert.match(top.reason ?? '', /Beat the typical Flexi Cap fund in 80%/);
  assert.ok(top.checks.every(c => c.ok));
  const fourth = verdict(peers[3], kind, q, picks, SHOW, MIN_PERIODS);
  assert.deepEqual([fourth.passes, fourth.rank, fourth.listed], [true, 4, false]);
  const young = verdict(peers[4], kind, q, picks, SHOW, MIN_PERIODS);
  assert.deepEqual([young.passes, young.rank, young.reason], [false, null, null]);
  assert.deepEqual(young.checks.map(c => c.ok), [false, true, true]);
  assert.match(young.checks[0].label, /4 years of history \(needs 5\+\)/);
  const short = verdict(peers[5], kind, q, picks, SHOW, MIN_PERIODS);
  assert.deepEqual(short.checks.map(c => c.ok), [true, true, false]);
  // index trackers aren't judged on consistency
  const idx = plannerKind({ category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }, FUND_QUERIES)!;
  assert.equal(verdict(fund(9, { category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }), idx.kind, idx.q, [], SHOW, MIN_PERIODS).checks.length, 2);
});

test('chart ranges start at the last NAV on or before the day n years back', () => {
  assert.equal(yearsBefore('2026-12-11', 3), '2023-12-11');
  assert.equal(yearsBefore('2024-02-29', 1), '2023-02-28');
  const pts = ['2023-12-01', '2023-12-08', '2023-12-15', '2024-06-14', '2026-12-11'].map((date, i) => ({ date, nav: 10 + i }));
  assert.deepEqual(lastYears(pts, 3).map(p => p.date), ['2023-12-08', '2023-12-15', '2024-06-14', '2026-12-11']);
  assert.equal(lastYears(pts, null).length, 5);
  assert.equal(lastYears(pts, 10).length, 5);
});

test('NAV change: total, and the yearly rate over a year or more', () => {
  const c = navChange([{ date: '2023-12-11', nav: 100 }, { date: '2026-12-11', nav: 133.1 }])!;
  assert.ok(Math.abs(c.total - 33.1) < 1e-9);
  assert.ok(Math.abs((c.yearly ?? 0) - 10) < 0.01);
  assert.equal(navChange([{ date: '2026-06-01', nav: 100 }, { date: '2026-12-01', nav: 105 }])!.yearly, null);
  assert.equal(navChange([{ date: '2026-06-01', nav: 100 }]), null);
});
