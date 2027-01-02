// node --test lib/mf.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FUND_QUERIES, type Fund, MIN_BEAT, MIN_PERIODS, pickFunds, SHOW } from './funds.ts';
import {
  categoryNote, EMPTY_VIEW, lockIn, sidesHref, similarName, type FundCategory, fmtAge, fmtDate, fromQuery, groupCategories, headline, inShort, isList, kindOf, lastYears, listQuery, medianOf, oneOffNote,
  navChange, pages, plannerKind, pts, readConsistency, readDrawdown, readReturn, readVolatility,
  openQuery, openView, scaleOf, sortBy, toQuery, verdict, yearEnds, yearsBefore,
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
    fund(1, { volatility: 12 }), fund(2, { volatility: 13 }), fund(3, { volatility: 14 }),
    fund(4, { volatility: 15 }), fund(5, { age_years: 4 }), fund(6, { rolling_3y_periods: 20 }),
  ];
  const picks = pickFunds(peers, q, peers.length);
  const top = verdict(peers[1], kind, q, picks, SHOW, MIN_PERIODS);
  assert.deepEqual([top.passes, top.rank, top.of, top.listed], [true, 2, 4, true]);
  assert.match(top.reason ?? '', /swings of 13% a year/);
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

test('the new page opens a category on consistency, trackers on 3-year return, and keeps a sort the link names', () => {
  assert.equal(openView('category=Flexi Cap').sort, 'rolling_3y_beat_pct');
  assert.equal(openView('category=Flexi Cap&sort=return_3y').sort, 'return_3y');
  assert.equal(openView('category=Index Fund (Equity)&tracks=NIFTY 50').sort, 'return_3y');
  assert.equal(openView('category=FoF Domestic&tracks=Gold').sort, 'return_3y');
  assert.equal(openView('q=parag').sort, 'return_3y');
  assert.equal(openView('code=122639').code, 122639);
  assert.equal(openView('category=Flexi Cap&page=2').page, 2);
});

test('the new page ranks nothing until a kind, a category or a search is chosen', () => {
  assert.equal(isList(openView('')), false);
  assert.equal(isList(openView('kind=equity')), false);
  assert.equal(openView('kind=shares').kind, undefined);
  for (const q of ['category=Gilt', 'q=parag', 'sort=return_5y', 'sort=return_3y', 'page=2', 'order=asc']) assert.equal(isList(openView(q)), true, q);
});

test('the new page\'s addresses round-trip', () => {
  for (const q of ['', 'kind=debt', 'category=Flexi+Cap', 'category=Flexi+Cap&page=2&sort=return_3y', 'category=Flexi+Cap&sort=return_5y&with=122639&code=5',
    'category=Index+Fund+%28Equity%29&tracks=NIFTY+50', 'q=parag&sort=age_years', 'sort=return_3y', 'code=122639']) {
    assert.equal(openQuery(openView(q)), q);
    assert.deepEqual(openView(openQuery(openView(q))), openView(q));
  }
  // Going back to 3-year return in a list of every fund keeps the list.
  assert.equal(isList(openView(openQuery(sortBy(openView('sort=return_5y'), 'return_3y')))), true);
});

test('every kind of fund the planner uses has a one-line meaning', () => {
  for (const q of Object.values(FUND_QUERIES)) assert.ok(categoryNote(q.category), q.category);
  assert.match(categoryNote('Life Cycle (10 years)')!, /bonds/);
  assert.equal(categoryNote('Something new'), null);
});

const typical = { return_1y: 5, return_3y: 12, return_5y: 13, rolling_3y_beat_pct: 50, volatility: 14, max_drawdown: -30 };

test('the headline follows the readings, in order', () => {
  const say = (over: Partial<Fund>, need = 5) => headline(fund(1, over), typical, need);
  assert.equal(say({ age_years: 4, rolling_3y_beat_pct: 90 }), 'Too new to judge: it needs about 5 years of history.');
  assert.equal(say({ age_years: 4 }, 3), 'Ahead of similar funds most of the time. It fell 30% at worst.');
  assert.equal(say({ max_drawdown: -40 }), 'Often ahead of similar funds, with deeper falls on the way. It fell 40% at worst.');
  assert.equal(say({ rolling_3y_beat_pct: 30 }), 'Behind similar funds more often than not. It fell 30% at worst.');
  assert.equal(say({ rolling_3y_beat_pct: 50 }), 'Ahead of similar funds about as often as behind. It fell 30% at worst.');
  assert.equal(say({ rolling_3y_beat_pct: null }), 'There isn’t enough to compare it with similar funds yet.');
  assert.match(say({ category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }), /^It copies the NIFTY 50/);
  assert.match(say({ category: 'FoF Domestic', tracks: 'Gold' }), /price of gold/);
});

test('scales hold the figure, the typical fund and the healthy stretch', () => {
  assert.deepEqual(scaleOf('max_drawdown', -34, -30), { min: -50, max: 0, low: -30, high: 0, mid: -30, band: 'Shallower than typical' });
  assert.deepEqual(scaleOf('max_drawdown', 0, 0), { min: -1, max: 0 }); // liquid funds: no fall to compare
  assert.deepEqual(scaleOf('volatility', 14, 10), { min: 0, max: 20, low: 0, high: 10, mid: 10, band: 'Steadier than typical' });
  for (const [v, m] of [[14.1, 12.9], [-3, 4], [4, -2], [0, 0], [120, 12]]) {
    const s = scaleOf('return_3y', v, m);
    assert.ok(s.min <= Math.min(v, m) && s.max >= Math.max(v, m) && s.max > s.min, `${v}, ${m}`);
  }
  assert.equal(inShort('max_drawdown', 'weak'), 'Deeper than the typical fund');
  assert.equal(inShort('volatility', null), null);
});

test('the middle of five or more funds', () => {
  assert.equal(medianOf([1, 2, 3, 4].map(n => fund(n))), null);
  const m = medianOf([9, 11, 10, 14, 12, null].map((v, i) => fund(i + 1, { return_3y: v })))!;
  assert.equal(m.return_3y, 11);
});

test('year ends, newest first, with each full year\'s change', () => {
  const ends = yearEnds([{ date: '2024-06-14', nav: 10 }, { date: '2024-12-27', nav: 11 }, { date: '2025-12-26', nav: 13.2 }, { date: '2026-12-18', nav: 12 }]);
  assert.deepEqual(ends.map(e => e.year), ['2026', '2025', '2024']);
  assert.deepEqual(ends.map(e => e.change === null ? null : Number(e.change.toFixed(1))), [-9.1, 20, null]);
});

test('a fund behind similar funds says so in the planner\'s checks', () => {
  const { kind, q } = plannerKind({ category: 'Flexi Cap', tracks: null }, FUND_QUERIES)!;
  const behind = fund(1, { rolling_3y_beat_pct: 40 });
  assert.deepEqual(verdict(behind, kind, q, [], SHOW, MIN_PERIODS, MIN_BEAT).checks.map(c => c.ok), [true, true, true, false]);
});

test('funds side by side travel in the address, and nothing else does', () => {
  assert.deepEqual(openView('compare=122639,120716,122639,abc,0,5,6'), { ...EMPTY_VIEW, compare: [122639, 120716, 5] });
  assert.equal(openQuery({ ...EMPTY_VIEW, category: 'Flexi Cap', compare: [122639, 120716] }), 'compare=122639,120716');
  assert.equal(sidesHref([1]), '/funds?compare=1');
  assert.deepEqual(openView('compare=').compare, []);
  assert.equal(isList(openView('compare=1,2&category=Liquid')), false);
  assert.equal(openView('category=Liquid').compare, undefined);
});

test('similar funds are named the way a sentence needs them', () => {
  assert.equal(similarName({ by: 'category', name: 'Flexi Cap' }), 'Flexi Cap funds');
  assert.equal(similarName({ by: 'tracks', name: 'NIFTY 50' }), 'NIFTY 50 index funds');
  assert.equal(similarName({ by: 'tracks', name: 'Gold' }), 'gold funds');
  assert.match(lockIn('ELSS (Tax Saver)')!, /three years/);
  assert.equal(lockIn('Flexi Cap'), null);
});

test('a headline never calls a fund steady that fell hard, nor hides a gain that came once', () => {
  const say = (over: Partial<Fund>) => headline(fund(1, over), typical, 5);
  assert.equal(say({ max_drawdown: -45 }), 'Often ahead of similar funds, with deeper falls on the way. It fell 45% at worst.');
  assert.equal(say({ max_drawdown: -12 }), 'Ahead of similar funds most of the time.');
  assert.match(say({ rolling_3y_periods: 30 }), /long enough to say/);
  const once = { date: '2022-04-08', pct: 122.3, count: 1, return_1y: null, return_3y: null, return_5y: 5.76 };
  assert.match(say({ category: 'Credit Risk', one_off: once }), /all at once, in Apr 2022/);
  assert.match(oneOffNote({ one_off: once, return_3y: 10, return_5y: 28.04 })!, /jumped 122%.* 5 years is 5\.8% a year, not 28\.0%\.$/);
  assert.match(oneOffNote({ one_off: { ...once, count: 4, return_3y: 6.4, return_5y: null }, return_3y: 10.1, return_5y: null })!, /4 separate weeks.* 3 years is 6\.4% a year, not 10\.1%/);
  assert.match(say({ category: 'Retirement', rolling_3y_beat_pct: null }), /nothing fair to compare/);
  assert.match(headline(fund(1, { age_years: 26, history_from: '2023-04-07', nav_date: '2026-12-31' }), typical, 5), /^We hold too little of its record/);
});

test('hundredths between two liquid funds are nobody’s news', () => {
  assert.equal(readVolatility(0.35, 0.24).tone, 'fair');
  assert.equal(readDrawdown(-0.07, -0.02).tone, null);
  assert.equal(readDrawdown(-2.2, -1.1).tone, 'weak');
  assert.equal(readConsistency(95, 26).tone, null);
});

test('a fund opened before the crash of 2020 is never said to have opened after it', () => {
  assert.match(readDrawdown(-12, -30, '2022-12-02', '2014-04-22').text, /only from 2022/);
  assert.match(readDrawdown(-12, -30, '2022-12-02', '2022-11-22').text, /starts after the 2020 crash/);
  assert.doesNotMatch(readDrawdown(-46, -40, '2021-12-14', '2021-11-22').text, /2020/); // it has been through as much since
});

test('a list of funds that don’t compare opens on the longest record, never on a return', () => {
  for (const c of ['Sectoral/Thematic', 'FoF Domestic', 'FoF Overseas', 'Index Fund (Equity)', 'Index Fund (Debt)', 'Retirement', 'Children\'s']) assert.equal(openView(`category=${c}`).sort, 'age_years', c);
  assert.equal(similarName({ by: 'kind', name: 'Pharma and healthcare' }), 'pharma and healthcare funds');
  assert.equal(similarName({ by: 'kind', name: 'MNC' }), 'MNC funds');
  assert.equal(similarName({ by: 'kind', name: 'Bond index funds ending in 2027' }), 'bond index funds ending in 2027');
});

test('a debt fund ahead or behind by hundredths is told that the gap is small', () => {
  const typical = { return_1y: 6, return_3y: 6.5, return_5y: 5.6, rolling_3y_beat_pct: 50, volatility: 0.2, max_drawdown: 0 };
  const say = (over: Partial<Fund>) => headline(fund(1, { group: 'Debt', category: 'Overnight', max_drawdown: 0, volatility: 0.2, rolling_3y_periods: 300, ...over }), typical, 1);
  assert.match(say({ return_3y: 6.45, rolling_3y_beat_pct: 0 }), /^Behind similar funds more often than not, but the gap is small/);
  assert.match(say({ return_3y: 6.55, rolling_3y_beat_pct: 95 }), /^Ahead of similar funds most of the time, but the gap is small/);
  assert.equal(say({ return_3y: 6.1, rolling_3y_beat_pct: 0 }), 'Behind similar funds more often than not.');
});
