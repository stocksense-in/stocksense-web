// node --test lib/checkup.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addFund, addStock, assetMix, concentration, emptyHoldings, fundKind, fundSplit, fundVerdict, HORIZON_YEARS, importPaper,
  level, LIMITS, mixGap, ordinal, parse, removeHolding, rows, sectorShares, setCash, totals,
  type FundQuote, type HoldingsState, type StockQuote,
} from './checkup.ts';
import { FUND_QUERIES, MIN_PERIODS, pickFunds, SHOW, type Fund } from './funds.ts';
import { mix } from './goals.ts';
import { buy, MAX_WEIGHT, newPortfolio } from './paper.ts';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

const quote = (symbol: string, price: number | null, sector_label: string | null): StockQuote =>
  ({ symbol, name: `${symbol} Ltd`, sector: null, sector_label, price });

const fund = (code: number, over: Partial<FundQuote> = {}): FundQuote => ({
  code, name: `Fund ${code}`, amc: 'AMC', group: 'Equity', category: 'Flexi Cap', tracks: null, age_years: 8, min_investment: 500,
  return_1y: 10, return_3y: 14, return_5y: 15, rolling_3y_beat_pct: 60, rolling_3y_periods: 200,
  volatility: 15, max_drawdown: -30, nav: 100, nav_date: '2026-12-10', ...over,
});

// The worked example: three stocks, a flexi cap fund held as units, a liquid fund held as a value, and cash.
function example(): { s: HoldingsState; stocks: Record<string, StockQuote>; funds: Record<number, FundQuote> } {
  let s = emptyHoldings();
  s = addStock(s, { symbol: 'infy', qty: 10, avg: 1_000 });     // ₹10,000 in, ₹12,000 now
  s = addStock(s, { symbol: 'TCS', qty: 5, avg: 3_000 });       // ₹15,000 in, ₹13,000 now
  s = addStock(s, { symbol: 'HDFCBANK', qty: 20, avg: 800 });   // ₹16,000 in, ₹17,500 now
  s = addFund(s, { code: 1, name: 'Flexi', invested: 100_000, units: 1_000, value: null }); // NAV 120: ₹1,20,000
  s = addFund(s, { code: 2, name: 'Liquid', invested: 50_000, units: null, value: 52_500 });
  s = setCash(s, 50_000);
  return {
    s,
    stocks: { INFY: quote('INFY', 1_200, 'IT Services'), TCS: quote('TCS', 2_600, 'IT Services'), HDFCBANK: quote('HDFCBANK', 875, 'Banking') },
    funds: {
      1: fund(1, { nav: 120 }),
      2: fund(2, { group: 'Debt', category: 'Liquid', nav: 1_500 }),
    },
  };
}

test('value and gain per holding and in total, worked in rupees', () => {
  const { s, stocks, funds } = example();
  const rs = rows(s, stocks, funds);
  const by = Object.fromEntries(rs.map(r => [r.key, r]));
  assert.equal(by.INFY.invested, 10_000);
  assert.equal(by.INFY.value, 12_000);
  assert.equal(by.INFY.gain, 2_000);
  close(by.INFY.gainPct as number, 20);
  assert.equal(by.TCS.gain, -2_000);
  close(by.TCS.gainPct as number, -13.333333, 1e-5);
  assert.equal(by['1'].value, 120_000);           // 1,000 units × NAV 120
  assert.equal(by['1'].fromNav, true);
  assert.equal(by['2'].value, 52_500);            // no units: the value entered
  assert.equal(by['2'].fromNav, false);

  const t = totals(rs, s.cash);
  assert.equal(t.invested, 191_000);
  assert.equal(t.value, 215_000);
  assert.equal(t.gain, 24_000);
  close(t.gainPct as number, 24_000 / 191_000 * 100);
  assert.equal(t.whole, 265_000);
  assert.deepEqual(t.missing, []);
});

test('weights are shares of everything, cash included', () => {
  const { s, stocks, funds } = example();
  const rs = rows(s, stocks, funds);
  const w = Object.fromEntries(rs.map(r => [r.key, r.weight as number]));
  close(w['1'], 120_000 / 265_000);
  close(w.HDFCBANK, 17_500 / 265_000);
  close(rs.reduce((a, r) => a + (r.weight ?? 0), 0) + 50_000 / 265_000, 1);
});

test('biggest position and top-3 share, for all holdings and for single stocks', () => {
  const { s, stocks, funds } = example();
  const c = concentration(rows(s, stocks, funds));
  assert.equal(c.biggest?.key, '1');
  close(c.top3, (120_000 + 52_500 + 17_500) / 265_000);
  assert.equal(c.biggestStock?.key, 'HDFCBANK');
  close(c.top3Stocks, 42_500 / 265_000);
  assert.equal(c.stocks, 3);
  assert.equal(c.funds, 2);
  assert.equal(level(17_500 / 265_000, LIMITS.stock), 'ok');
});

test('one stock over a quarter of everything is a high exposure, as in Paper Trading', () => {
  assert.equal(LIMITS.stock.high * 100, MAX_WEIGHT);
  let s = addStock(emptyHoldings(), { symbol: 'A', qty: 30, avg: 100 });
  s = addStock(s, { symbol: 'B', qty: 70, avg: 100 });
  const c = concentration(rows(s, { A: quote('A', 100, 'Energy'), B: quote('B', 100, 'Energy') }, {}));
  close(c.biggestStock?.weight as number, 0.7);
  assert.equal(level(0.7, LIMITS.stock), 'high');
  assert.equal(level(0.25, LIMITS.stock), 'watch');
  assert.equal(level(0.1, LIMITS.stock), 'ok');
  assert.equal(level(-0.2, LIMITS.mix), 'high'); // distance either way
});

test('sector concentration of the direct stocks', () => {
  const { s, stocks, funds } = example();
  const rs = rows(s, stocks, funds);
  const sec = sectorShares(rs, totals(rs, s.cash).whole);
  assert.deepEqual(sec.map(x => x.sector), ['IT Services', 'Banking']);
  assert.equal(sec[0].value, 25_000);
  assert.deepEqual(sec[0].symbols, ['INFY', 'TCS']);
  close(sec[0].share, 25_000 / 265_000);
  close(sec[0].ofStocks, 25_000 / 42_500);
});

test('mix against the planner: cash counts with debt, gaps in rupees add up to zero', () => {
  const { s, stocks, funds } = example();
  const m = assetMix(rows(s, stocks, funds), s.cash);
  assert.deepEqual(m, { stocks: 42_500, equityFunds: 120_000, debtFunds: 52_500, gold: 0, cash: 50_000, total: 265_000 });
  const target = mix(HORIZON_YEARS['5y'], 'moderate'); // 55% equity, 35% debt, 10% gold
  const g = Object.fromEntries(mixGap(m, target).map(x => [x.part, x]));
  assert.equal(g.equity.have, 162_500);
  close(g.equity.targetRupees, 145_750);
  close(g.equity.diff, 16_750);
  assert.equal(g.equity.level, 'watch');           // 6.3 points over
  assert.equal(g.debt.have, 102_500);
  close(g.debt.diff, 9_750);
  assert.equal(g.debt.level, 'ok');                // 3.7 points over
  close(g.gold.diff, -26_500);
  assert.equal(g.gold.level, 'watch');             // 10 points under
  close(g.equity.diff + g.debt.diff + g.gold.diff, 0);
  assert.deepEqual(mixGap({ stocks: 0, equityFunds: 0, debtFunds: 0, gold: 0, cash: 0, total: 0 }, target), []);
});

test('a short horizon suggests no shares at all', () => {
  const target = mix(HORIZON_YEARS['1y'], 'aggressive');
  const g = mixGap({ stocks: 80_000, equityFunds: 0, debtFunds: 0, gold: 0, cash: 20_000, total: 100_000 }, target);
  assert.equal(g[0].target, 0);
  close(g[0].diff, 80_000);
  assert.equal(g[0].level, 'high');
});

test('how funds count in the mix', () => {
  assert.deepEqual(fundSplit({ group: 'Equity', category: 'Mid Cap', tracks: null }).split, { equity: 1, debt: 0, gold: 0 });
  assert.deepEqual(fundSplit({ group: 'Debt', category: 'Liquid', tracks: null }).split, { equity: 0, debt: 1, gold: 0 });
  assert.deepEqual(fundSplit({ group: 'Fund of Funds', category: 'FoF Domestic', tracks: 'Gold' }).split, { equity: 0, debt: 0, gold: 1 });
  assert.deepEqual(fundSplit({ group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }).split, { equity: 1, debt: 0, gold: 0 });
  assert.deepEqual(fundSplit({ group: 'Hybrid', category: 'Arbitrage', tracks: null }).split, { equity: 0, debt: 1, gold: 0 });
  assert.equal(fundSplit({ group: 'Hybrid', category: 'Aggressive Hybrid', tracks: null }).split.equity, 0.7);
  const multi = fundSplit({ group: 'Hybrid', category: 'Multi Asset Allocation', tracks: null }).split;
  close(multi.equity + multi.debt + multi.gold, 1);
  assert.ok(fundSplit({ group: 'Solution Oriented', category: 'Retirement', tracks: null }).note);
  // A hybrid fund's value splits across the parts.
  let s = addFund(emptyHoldings(), { code: 9, name: 'Hybrid', invested: 90_000, units: null, value: 100_000 });
  s = setCash(s, 0);
  const m = assetMix(rows(s, {}, { 9: fund(9, { group: 'Hybrid', category: 'Aggressive Hybrid' }) }), 0);
  close(m.equityFunds, 70_000);
  close(m.debtFunds, 30_000);
});

test('holdings without a price are left out of the totals and named', () => {
  let s = addStock(emptyHoldings(), { symbol: 'A', qty: 10, avg: 100 });
  s = addStock(s, { symbol: 'GONE', qty: 10, avg: 100 });
  s = addFund(s, { code: 5, name: 'Units only', invested: 1_000, units: 10, value: null });
  const rs = rows(s, { A: quote('A', 110, null) }, {});
  const t = totals(rs, 0);
  assert.equal(t.value, 1_100);
  assert.equal(t.invested, 1_000);
  assert.deepEqual(t.missing, ['GONE', 'Units only']);
  assert.equal(sectorShares(rs, t.whole)[0].sector, 'Not classified');
});

test('adding shares already held averages the price; funds add up when measured alike', () => {
  let s = addStock(emptyHoldings(), { symbol: 'INFY', qty: 10, avg: 1_000 });
  s = addStock(s, { symbol: 'INFY', qty: 30, avg: 1_400 });
  assert.equal(s.holdings.length, 1);
  assert.deepEqual(s.holdings[0], { id: 1, kind: 'stock', symbol: 'INFY', qty: 40, avg: 1_300 });
  assert.equal(addStock(s, { symbol: 'BAD SYMBOL', qty: 1, avg: 1 }), s);
  assert.equal(addStock(s, { symbol: 'X', qty: 1.5, avg: 1 }), s);

  let f = addFund(emptyHoldings(), { code: 7, name: 'F', invested: 10_000, units: 100, value: null });
  f = addFund(f, { code: 7, name: 'F', invested: 5_000, units: 40, value: null });
  assert.deepEqual(f.holdings[0], { id: 1, kind: 'fund', code: 7, name: 'F', invested: 15_000, units: 140, value: null });
  f = addFund(f, { code: 7, name: 'F', invested: 20_000, units: null, value: 24_000 }); // measured differently: replaces
  assert.deepEqual(f.holdings[0], { id: 1, kind: 'fund', code: 7, name: 'F', invested: 20_000, units: null, value: 24_000 });
  assert.equal(addFund(f, { code: 8, name: 'G', invested: 1, units: null, value: null }), f); // needs units or a value
  assert.equal(removeHolding(f, 1).holdings.length, 0);
});

test('importing the paper portfolio twice updates the same stocks and keeps funds', () => {
  const now = new Date('2026-12-01T05:00:00Z');
  let p = newPortfolio(now);
  const r1 = buy(p, { symbol: 'INFY', qty: 10, price: 1_200 }, now);
  assert.ok(r1.ok);
  p = r1.portfolio;
  let s = addFund(emptyHoldings(), { code: 1, name: 'Flexi', invested: 5_000, units: 50, value: null });
  s = importPaper(s, p);
  s = importPaper(s, p);
  assert.equal(s.holdings.length, 2);
  assert.deepEqual(s.holdings.find(h => h.kind === 'stock'), { id: 2, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1_200 });
  assert.equal(s.cash, p.cash);
});

test('saved holdings round-trip; damaged ones are dropped', () => {
  const { s } = example();
  assert.deepEqual(parse(JSON.stringify(s)), s);
  assert.equal(parse(null), null);
  assert.equal(parse('{bad'), null);
  assert.equal(parse(JSON.stringify({ version: 2, holdings: [] })), null);
  const odd = parse(JSON.stringify({
    version: 1, cash: -5, nextId: 1,
    holdings: [{ id: 3, kind: 'stock', symbol: 'A', qty: 1, avg: 10 }, { id: 3, kind: 'stock', symbol: 'B', qty: 2, avg: 10 },
      { kind: 'stock', symbol: 'C', qty: -1, avg: 10 }, { kind: 'fund', code: 1, name: 'F', invested: 1 }, null],
  }));
  assert.equal(odd?.cash, 0);
  assert.deepEqual(odd?.holdings.map(h => h.id), [3, 4]); // a repeated id gets a fresh one
  assert.equal(odd?.nextId, 5);
});

test('a held fund is judged by the planner\'s rule for its kind', () => {
  assert.equal(fundKind({ group: 'Equity', category: 'Flexi Cap', tracks: null }, FUND_QUERIES)?.name, 'Flexi Cap Fund');
  assert.equal(fundKind({ group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }, FUND_QUERIES)?.name, 'Index Fund (NIFTY 50)');
  assert.equal(fundKind({ group: 'Debt', category: 'Liquid', tracks: null }, FUND_QUERIES)?.name, 'Liquid Fund');
  // Kinds the planner doesn't suggest use its rule for that style of fund.
  const next50 = fundKind({ group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY Next 50' }, FUND_QUERIES);
  assert.deepEqual(next50, { name: null, query: { category: 'Index Fund (Equity)', tracks: 'NIFTY Next 50', style: 'passive', minAge: 3 } });
  assert.deepEqual(fundKind({ group: 'Equity', category: 'Large Cap', tracks: null }, FUND_QUERIES)?.query,
    { category: 'Large Cap', style: 'active', minAge: 5 });
  assert.equal(fundKind({ group: 'Debt', category: 'Gilt', tracks: null }, FUND_QUERIES)?.query.style, 'debt');
  assert.equal(fundKind({ group: 'Equity', category: 'Sectoral/Thematic', tracks: null }, FUND_QUERIES), null);
  assert.equal(fundKind({ group: 'Solution Oriented', category: 'Retirement', tracks: null }, FUND_QUERIES), null);
});

test('fund verdicts reuse pickFunds: rank among those that pass, listed when in the planner\'s top three', () => {
  const kind = fundKind({ group: 'Equity', category: 'Flexi Cap', tracks: null }, FUND_QUERIES)!;
  const peers: Fund[] = [
    fund(1, { rolling_3y_beat_pct: 90 }), fund(2, { rolling_3y_beat_pct: 80 }), fund(3, { rolling_3y_beat_pct: 70 }),
    fund(4, { rolling_3y_beat_pct: 60 }), fund(5, { age_years: 2 }), fund(6, { rolling_3y_periods: 10 }),
  ];
  const ranked = pickFunds(peers, kind.query, peers.length);
  assert.equal(ranked.length, 4);

  const top = fundVerdict(peers[1], kind, ranked, SHOW, MIN_PERIODS);
  assert.deepEqual([top.passes, top.rank, top.of, top.listed], [true, 2, 4, true]);
  assert.match(top.why, /^Passes: 2nd of the 4 Flexi Cap funds that pass, so the goal planner lists it\. Beat the typical/);

  const fourth = fundVerdict(peers[3], kind, ranked, SHOW, MIN_PERIODS);
  assert.deepEqual([fourth.passes, fourth.rank, fourth.listed], [true, 4, false]);

  const young = fundVerdict(peers[4], kind, ranked, SHOW, MIN_PERIODS);
  assert.equal(young.passes, false);
  assert.match(young.why, /2\.0 years old: the rule wants 5\+ years/);
  assert.match(fundVerdict(peers[5], kind, ranked, SHOW, MIN_PERIODS).why, /Only 10 rolling 3-year periods/);

  // Index trackers: ranked by 3-year return, which mostly reflects cost.
  const ix = fundKind({ group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }, FUND_QUERIES)!;
  const trackers = [fund(10, { return_3y: 12.1 }), fund(11, { return_3y: 11.6 })];
  const v = fundVerdict(trackers[1], ix, pickFunds(trackers, ix.query, 2), SHOW, MIN_PERIODS);
  assert.match(v.why, /11\.60% a year over 3 years against 12\.10% for the best/);
  // A kind the planner doesn't suggest is never "listed".
  const lc = fundKind({ group: 'Equity', category: 'Large Cap', tracks: null }, FUND_QUERIES)!;
  const one = [fund(20, { category: 'Large Cap' })];
  assert.equal(fundVerdict(one[0], lc, pickFunds(one, lc.query, 1), SHOW, MIN_PERIODS).listed, false);
});

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});
