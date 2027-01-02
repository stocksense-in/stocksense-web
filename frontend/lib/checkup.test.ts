// node --test lib/checkup.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addFund, addStock, allChecks, alreadyIn, assetMix, bringInto, concentration, emptyHoldings, findings, fundKind, leavingCost, MAX_HOLDINGS, overlaps, setNote, fundSplit, fundVerdict, hasVirtual, HORIZON_YEARS, importPaper,
  level, LIMITS, mixGap, parse, removeHolding, setBought, replacedByPaper, rows, sectorShares, setCash, setComplete, totals,
  type FundQuote, type HoldingsState, type StockQuote,
} from './checkup.ts';
import type { Item } from './bringIn.ts';
import { FUND_QUERIES, MIN_PERIODS, pickFunds, SHOW, type Fund } from './funds.ts';
import { mix } from './goals.ts';
import { taxRange } from './tax.ts';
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
  assert.deepEqual(s.holdings.find(h => h.kind === 'stock'), { id: 2, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1_200, from: 'paper' });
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
    fund(1, { volatility: 12 }), fund(2, { volatility: 13 }), fund(3, { volatility: 14 }),
    fund(4, { volatility: 15 }), fund(5, { age_years: 2 }), fund(6, { rolling_3y_periods: 10 }),
  ];
  const ranked = pickFunds(peers, kind.query, peers.length);
  assert.equal(ranked.length, 4);

  const top = fundVerdict(peers[1], kind, ranked, SHOW, MIN_PERIODS);
  assert.deepEqual([top.passes, top.rank, top.of, top.listed], [true, 2, 4, true]);
  assert.match(top.why, /^Passes: 2nd of the 4 Flexi Cap funds that pass, so the goal planner lists it\. \d+ years in our data and swings of 13% a year/);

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
  assert.match(v.why, /11\.60% a year over 3 years against 12\.10% for the highest/);
  // A kind the planner doesn't suggest is never "listed".
  const lc = fundKind({ group: 'Equity', category: 'Large Cap', tracks: null }, FUND_QUERIES)!;
  const one = [fund(20, { category: 'Large Cap' })];
  assert.equal(fundVerdict(one[0], lc, pickFunds(one, lc.query, 1), SHOW, MIN_PERIODS).listed, false);
});

test('trackers: the wording is right whether they are ranked by return or by cost', () => {
  const kind = fundKind({ group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }, FUND_QUERIES)!;
  const say = (list: FundQuote[], code: number) => fundVerdict(list.find(f => f.code === code)!, kind, pickFunds(list, kind.query, list.length), SHOW, MIN_PERIODS).why;
  const dear = [fund(1, { return_3y: 12.1 }), fund(2, { return_3y: 11.6 }), fund(3, { return_3y: 11.9 })];
  assert.match(say(dear, 1), /1st of the 3 .* 12\.10% a year over 3 years is the highest of them/);
  assert.match(say(dear, 2), /3rd of the 3 .* 11\.60% a year over 3 years against 12\.10% for the highest/);
  assert.doesNotMatch(say(dear, 1), /cost.*%|lowest/);

  // The lowest cost comes first, though another fund has the highest return.
  const costed = [fund(1, { return_3y: 12.1, expense_ratio: 0.3 }), fund(2, { return_3y: 11.6, expense_ratio: 0.1 }), fund(3, { return_3y: 11.9, expense_ratio: 0.2 })];
  assert.match(say(costed, 2), /1st of the 3 .* costs 0\.10% a year, the lowest known cost among them; .* returned 11\.60% a year/);
  assert.match(say(costed, 1), /3rd of the 3 .* costs 0\.30% a year against 0\.10% for the lowest: .* returned 12\.10% a year/);
  for (const c of [1, 2, 3]) assert.doesNotMatch(say(costed, c), /highest|best/);

  const most = [...costed, fund(4, { return_3y: 11.8, expense_ratio: 0.25 }), fund(5, { return_3y: 13, expense_ratio: null })];
  assert.match(say(most, 5), /5th of the 5 .* cost isn't known, so it comes after/);
});

test('why a fund doesn\'t pass: too new, or behind', () => {
  const kind = fundKind({ group: 'Equity', category: 'Flexi Cap', tracks: null }, FUND_QUERIES)!;
  const miss = (f: FundQuote) => fundVerdict(f, kind, pickFunds([f], kind.query, 1), SHOW, MIN_PERIODS);
  assert.equal(miss(fund(1, { age_years: 2 })).miss, 'new');
  assert.equal(miss(fund(1, { rolling_3y_periods: 10 })).miss, 'new');
  assert.equal(miss(fund(1)).miss, undefined);
  const behind = miss(fund(1, { rolling_3y_beat_pct: 42 }));
  assert.equal(behind.miss, 'behind');
  assert.match(behind.why, /in 42\.0% of 3-year periods: the rule wants more than half/);
});

test('practice holdings are marked, survive a save, and never mix with real ones', () => {
  const p = buy(newPortfolio(new Date('2026-12-01T05:00:00Z')), { symbol: 'INFY', qty: 10, price: 1_200, sector: null }, new Date('2026-12-01T05:00:00Z'));
  assert.ok(p.ok);
  const real = addStock(addStock(emptyHoldings(), { symbol: 'INFY', qty: 3, avg: 900 }), { symbol: 'TCS', qty: 1, avg: 3_000 });
  assert.equal(hasVirtual(real), false);
  assert.deepEqual(replacedByPaper(real, p.portfolio), ['INFY']);
  const both = importPaper(real, p.portfolio);
  assert.deepEqual(both.holdings.map(h => h.kind === 'stock' && h.from), ['paper', undefined]);
  assert.equal(both.cashFrom, 'paper');
  assert.equal(hasVirtual(both), true);
  assert.deepEqual(parse(JSON.stringify(both)), both);
  assert.deepEqual(replacedByPaper(both, p.portfolio), []);
  // A real purchase takes the virtual one's place; typed cash is real.
  const back = setCash(addStock(both, { symbol: 'INFY', qty: 5, avg: 1_000 }), 100);
  assert.deepEqual(back.holdings[0], { id: 1, kind: 'stock', symbol: 'INFY', qty: 5, avg: 1_000 });
  assert.equal(hasVirtual(back), false);
  assert.deepEqual(setComplete(setComplete(real, true), false), real);
});

const run = (s: HoldingsState, stocks: Record<string, StockQuote>, funds: Record<number, FundQuote> = {}, over: Partial<Parameters<typeof allChecks>[0]> = {}) => {
  const rs = rows(s, stocks, funds);
  return allChecks({ rows: rs, whole: totals(rs, s.cash).whole, gaps: [], complete: s.complete, stocks: [], funds: [], ...over });
};

test('one holding raises no alarm about spread until the list is said to be everything', () => {
  const s = addStock(emptyHoldings(), { symbol: 'INFY', qty: 10, avg: 1_000 });
  const q = { INFY: quote('INFY', 1_200, 'IT Services') };
  assert.deepEqual(run(s, q), []);
  const all = run(setComplete(s, true), q);
  assert.deepEqual(all.map(f => [f.id, f.level]), [['company', 'high']]);
  assert.equal(all[0].title, 'One company is 100% of everything');
});

test('findings: high before watch, then companies, mix, and holdings with the most misses first; what repeats a finding is left out', () => {
  let s = emptyHoldings();
  const q: Record<string, StockQuote> = {};
  for (const [symbol, qty, sector] of [['A', 20, 'Banking'], ['B', 15, 'Banking'], ['C', 12, 'IT'], ['D', 3, 'FMCG']] as const) {
    s = addStock(s, { symbol, qty, avg: 100 });
    q[symbol] = quote(symbol, 100, sector);
  }
  s = setCash(s, 5_000); // ₹5,000 of shares and ₹5,000 cash
  const rs = rows(s, q, {});
  const gaps = mixGap(assetMix(rs, s.cash), { equity: 0.55, debt: 0.35, gold: 0.1 });
  const no = { question: 'Is the business making money?', reason: '' };
  const checks = run(s, q, {}, { gaps, stocks: [{ id: 1, judged: 7, failed: [no] }, { id: 2, judged: 6, failed: [no, no] }, { id: 3, judged: 7, failed: [] }] });
  assert.deepEqual(checks.map(c => [c.id, c.level]), [['company', 'watch'], ['three', 'watch'], ['sector', 'watch'], ['mix', 'watch'], ['stock-2', 'watch'], ['stock-1', 'watch'], ['stock-3', 'ok']]);
  assert.deepEqual(findings(checks).map(c => c.id), ['company', 'mix', 'stock-2', 'stock-1']);
  assert.equal(checks[0].title, 'Three companies are 47% of everything');
  assert.equal(checks[0].reason, 'A Ltd 20%, B Ltd 15% and C Ltd 12%. Under 10% each is usually comfortable.');
  assert.equal(checks[2].title, '35% is in one sector, Banking');
  assert.equal(checks[3].reason, '50% now, 35% planned.');
  assert.equal(checks[4].title, 'B Ltd misses 2 of 6 checks');
  // A level that is high comes before every watch, whatever its place.
  const high = findings([{ ...checks[0] }, { ...checks[3], level: 'high' }]);
  assert.deepEqual(high.map(c => c.id), ['mix', 'company']);
  // Levels are the page's own: each finding's share against LIMITS.
  assert.equal(checks[0].level, level(concentration(rs).biggestStock!.weight!, LIMITS.stock));
});

test('every finding states its figure and its range, and none tells anyone to buy or sell', () => {
  const { s, stocks, funds } = example();
  const checks = run(s, stocks, funds, {
    gaps: mixGap(assetMix(rows(s, stocks, funds), s.cash), mix(5, 'moderate')),
    stocks: [{ id: 1, judged: 7, failed: [{ question: 'Is there too much debt?', reason: '' }] }],
    funds: [{ id: 4, passes: false, miss: 'behind', beat: 42 }, { id: 5, passes: true, beat: 70 }, { id: 9, passes: false, miss: 'new', beat: null }],
  });
  assert.ok(checks.length >= 7);
  for (const c of checks) {
    if (c.id !== 'mix' && c.level !== 'ok') assert.match(`${c.title} ${c.reason}`, /\d/, c.id);
    assert.ok(c.range.length > 20, c.id);
    assert.doesNotMatch(`${c.title} ${c.reason} ${c.range} ${c.usually} ${c.costs}`, /\b(sell now|reduce|best|recommend\w*|you should|must)\b/i, c.id);
  }
  assert.ok(!checks.some(c => c.id === 'fund-9')); // too new isn't a warning
  assert.match(checks.find(c => c.id === 'fund-4')!.title, /behind similar funds more often than not/);
});

test('a share just past its line never reads as being on it', () => {
  let s = emptyHoldings();
  s = addStock(s, { symbol: 'A', qty: 103, avg: 1 });
  s = setComplete(setCash(s, 897), true);
  assert.equal(run(s, { A: quote('A', 1, null) })[0].title, 'One company is 10.3% of everything');
});

test('a purchase date can be given and taken away, survives a reload, and goes when more is added', () => {
  let s = addStock(emptyHoldings(), { symbol: 'INFY', qty: 10, avg: 1000 });
  const id = s.holdings[0].id;
  s = setBought(s, id, '2025-06-02');
  assert.equal(parse(JSON.stringify(s))!.holdings[0].bought, '2025-06-02');
  assert.equal(setBought(s, id, '2025-02-31'), s);
  assert.ok(!('bought' in setBought(s, id, null).holdings[0]));
  assert.ok(!('bought' in addStock(s, { symbol: 'INFY', qty: 1, avg: 1200 }).holdings[0]));
  assert.ok(!('bought' in parse(JSON.stringify({ ...s, holdings: [{ ...s.holdings[0], bought: 'soon' }] }))!.holdings[0]));
});

// ── bringing in a list ──────────────────────────────────────────────────────

const infy: Item = { kind: 'stock', symbol: 'INFY', name: 'Infosys', qty: 10, avg: 1_400 };
const flexi = (o: Partial<Extract<Item, { kind: 'fund' }>> = {}): Item => ({ kind: 'fund', code: 1, name: 'Flexi', units: 100, value: null, invested: 5_000, ...o });

test('replacing the list keeps cash, notes and the day bought, and nothing else that the file doesn’t have', () => {
  let s = addStock(addStock(emptyHoldings(), { symbol: 'INFY', qty: 10, avg: 1_300 }), { symbol: 'TCS', qty: 1, avg: 3_000 });
  const note = { at: '2026-01-05', reasons: [] } as unknown as Parameters<typeof setNote>[2];
  s = setComplete(setCash(setNote(setBought(s, 1, '2025-06-02'), 1, note), 5_000), true);
  const { state, left } = bringInto(s, [infy, flexi()], { mode: 'replace' });
  assert.deepEqual(left, []);
  assert.deepEqual(state, { version: 1, cash: 5_000, nextId: 4, holdings: [
    { id: 1, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1_400, note, bought: '2025-06-02' },
    { id: 3, kind: 'fund', code: 1, name: 'Flexi', invested: 5_000, units: 100, value: null },
  ] });
  assert.deepEqual(parse(JSON.stringify(state)), state);
  assert.ok(!('bought' in bringInto(s, [{ ...infy, qty: 12 }], { mode: 'replace' }).state.holdings[0])); // more were bought since
});

test('adding: what is in both takes the file’s figures or is added up, as chosen', () => {
  const s = addFund(addStock(addStock(emptyHoldings(), { symbol: 'INFY', qty: 10, avg: 1_200 }), { symbol: 'TCS', qty: 1, avg: 3_000 }), { code: 1, name: 'Flexi', units: 100, value: null, invested: 5_000 });
  const file = [infy, flexi(), flexi({ plan: 'regular' })];
  assert.deepEqual(alreadyIn(s, file), [infy, flexi()]); // the regular plan is another holding
  const same = bringInto(s, file, { mode: 'add', both: 'file' }).state.holdings, sum = bringInto(s, file, { mode: 'add', both: 'sum' }).state.holdings;
  assert.deepEqual(same.map(h => (h.kind === 'stock' ? [h.symbol, h.qty, h.avg] : [h.code, h.units, h.invested])), [['INFY', 10, 1_400], ['TCS', 1, 3_000], [1, 100, 5_000], [1, 100, 5_000]]);
  assert.deepEqual(sum.map(h => (h.kind === 'stock' ? [h.symbol, h.qty, h.avg] : [h.code, h.units, h.invested])), [['INFY', 20, 1_300], ['TCS', 1, 3_000], [1, 200, 10_000], [1, 100, 5_000]]);
  assert.equal(bringInto(s, file, { mode: 'add', both: 'file' }).state.holdings[3].kind === 'fund' && same[3].id, 4);
});

test('one share in two accounts is one holding, and what can’t go in is named', () => {
  const two = bringInto(emptyHoldings(), [infy, { ...infy, avg: 1_000 }], { mode: 'replace' });
  assert.deepEqual(two.state.holdings.map(h => h.kind === 'stock' && [h.qty, h.avg]), [[20, 1_200]]);
  // Units and a value can't be added up without a price.
  const mixed = bringInto(addFund(emptyHoldings(), { code: 1, name: 'Flexi', invested: 5_000, units: null, value: 9_000 }), [flexi()], { mode: 'add', both: 'sum' });
  assert.deepEqual(mixed.left, ['Flexi']);
  assert.equal(mixed.state.holdings[0].kind === 'fund' && mixed.state.holdings[0].value, 9_000);
  const lots: Item[] = Array.from({ length: MAX_HOLDINGS + 2 }, (_, i) => ({ ...infy, symbol: `S${i}`, name: `S${i}` }));
  const full = bringInto(emptyHoldings(), lots, { mode: 'replace' });
  assert.deepEqual([full.state.holdings.length, full.left], [MAX_HOLDINGS, [`S${MAX_HOLDINGS}`, `S${MAX_HOLDINGS + 1}`]]);
});

test('practice shares never mix with a file’s: they give way, and practice cash goes with them', () => {
  const p = buy(newPortfolio(new Date('2026-12-01T05:00:00Z')), { symbol: 'INFY', qty: 10, price: 1_200, sector: null }, new Date('2026-12-01T05:00:00Z'));
  assert.ok(p.ok);
  const s = importPaper(emptyHoldings(), p.portfolio);
  assert.deepEqual(alreadyIn(s, [infy]), []);
  const swapped = bringInto(s, [infy], { mode: 'replace' }).state;
  assert.deepEqual([hasVirtual(swapped), swapped.cash], [false, 0]);
  assert.deepEqual(bringInto(s, [infy], { mode: 'add', both: 'sum' }).state.holdings, [{ id: 1, kind: 'stock', symbol: 'INFY', qty: 10, avg: 1_400 }]);
});

// ── fourteen shares and four funds ──────────────────────────────────────────

test('someone with most of it in two companies: one cause is said once, so the rest is seen', () => {
  let s = emptyHoldings();
  const q: Record<string, StockQuote> = {};
  const add = (symbol: string, value: number, sector: string) => { s = addStock(s, { symbol, qty: value / 100, avg: 80 }); q[symbol] = quote(symbol, 100, sector); };
  add('BANK', 360_000, 'Banking'); add('OIL', 270_000, 'Energy'); add('LENDER', 20_000, 'Banking');
  for (let i = 0; i < 11; i++) add(`S${i}`, 10_000, `Sector ${i}`);
  for (const code of [1, 2, 3, 4]) s = addFund(s, { code, name: `F${code}`, invested: 40_000, units: 500, value: null, ...(code === 4 && { plan: 'regular' as const }) });
  const twin = { code: 40, isin: null, nav: 100, nav_date: '2026-12-10', gap_1y: 1, gap_3y: 1, gap_5y: 1 };
  const funds: Record<number, FundQuote> = { 1: fund(1), 2: fund(2), 3: fund(3, { group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50' }), 4: fund(4, { category: 'Small Cap', regular: twin }) };
  const rs = rows(s, q, funds), no = { question: 'Is there too much debt?', reason: '' };
  const cost = (id: number) => { const r = rs.find(x => x.id === id)!; return leavingCost({ holding: r.kind, gain: r.gain, kind: 'equity', range: taxRange(r.gain ?? 0, 'equity', '2026-12-22') }); };
  const watched = [{ id: 9, stop: false, head: 'NSE has this share under extra watch', means: ['The whole price has to be in your account before you order.', 'Second.'], why: ['NSE lists shares whose price has moved a lot.'] }];
  const checks = run(s, q, funds, { watched, overlaps: overlaps(s, funds), cost, regular: [{ id: 18, label: 'Fund 4 (Regular)', cost: 500 }],
    stocks: s.holdings.slice(0, 14).map((h, i) => ({ id: h.id, judged: 7, failed: i < 8 ? [no] : [] })) });
  const found = findings(checks);
  assert.deepEqual(found.map(f => f.id), ['company', 'watch-9', 'regular', 'overlap-15', 'stocks']);
  assert.equal(found[0].title, 'Two companies are 66% of everything');
  assert.equal(found[0].level, 'high');
  assert.match(found[0].usually, /about ₹4,80,000 of new money elsewhere to bring BANK Ltd under 25% that way/); // 3,60,000 / 0.25 - 9,60,000
  assert.match(found[0].costs!, /^BANK Ltd: Tax falls due only on a sale.*gain of ₹72,000 would bring no tax if it was held over a year, or ₹14,976 if not/);
  assert.match(found[1].reason, /It is 1% of everything/);
  assert.match(found[2].costs!, /Starting new SIPs in the direct plan costs nothing.*April 2025\.$/);
  assert.doesNotMatch(found[2].costs!, /up to 3%/);
  assert.equal(found[3].title, 'Two of your funds do the same job');
  assert.match(found[3].costs!, /exit load, up to 3%/);
  assert.equal(found[4].title, '8 of your 14 companies miss at least one check');
  // Nothing is hidden: what was left out is still in the full list.
  assert.deepEqual(checks.filter(c => c.level !== 'ok' && !found.includes(c)).map(c => c.id).slice(0, 2), ['three', 'sector']);
  assert.ok(found.every(f => f.usually && f.range));
});

test('a share that can’t be sold comes before everything', () => {
  let s = emptyHoldings();
  for (const symbol of ['A', 'B', 'C']) s = addStock(s, { symbol, qty: 1, avg: 100 });
  const q = Object.fromEntries(['A', 'B', 'C'].map(k => [k, quote(k, k === 'C' ? 10 : 100, null)]));
  const watched = [{ id: 3, stop: true, head: 'Trading in this share is suspended', means: ['You can’t sell it now.'], why: [] }];
  assert.deepEqual(findings(run(s, q, {}, { watched })).map(f => f.id), ['watch-3', 'company']);
});

test('funds overlap by index or kind, never by sector, and two plans of one fund are said to be one', () => {
  const of = (...fs: [number, Partial<FundQuote>, 'regular'?][]) => {
    let s = emptyHoldings();
    for (const [code, , plan] of fs) s = addFund(s, { code, name: `F${code}`, invested: 1, units: 1, value: null, ...(plan && { plan }) });
    return overlaps(s, Object.fromEntries(fs.map(([code, o]) => [code, fund(code, o)])));
  };
  assert.deepEqual(of([1, { tracks: 'NIFTY 50' }], [2, { tracks: 'NIFTY 50' }], [3, { tracks: 'Gold' }]), [{ ids: [1, 2], job: 'NIFTY 50', copies: true }]);
  assert.deepEqual(of([1, { category: 'Sectoral/Thematic' }], [2, { category: 'Sectoral/Thematic' }]), []);
  assert.deepEqual(of([1, { group: 'Other', category: 'FoF Domestic' }], [2, { group: 'Other', category: 'FoF Domestic' }]), []);
  assert.deepEqual(of([1, {}], [1, {}, 'regular']), [{ ids: [1, 2], job: null, copies: false }]);
  assert.deepEqual(of([1, {}], [2, { category: 'Small Cap' }]), []);
});

test('what leaving costs at a price shown late names its day, never today', () => {
  for (const gain of [1_000, -5]) {
    const text = leavingCost({ holding: 'stock', gain, kind: 'equity', range: taxRange(gain, 'equity', '2026-12-22'), day: '23 Nov' })!;
    assert.ok(text.includes('23 Nov') && !text.includes('today'), text);
  }
});

test('what leaving costs, in words', () => {
  const say = (o: Partial<Parameters<typeof leavingCost>[0]>) => leavingCost({ holding: 'fund', gain: 1_000, kind: 'equity', range: taxRange(1_000, 'equity', '2026-12-22'), ...o });
  assert.match(say({ gain: -5, range: null })!, /no gain to tax/);
  assert.match(say({ kind: 'debt', range: null })!, /income-tax slab/);
  assert.match(say({ kind: null, range: null })!, /depends on what the fund holds/);
  assert.match(say({ elss: true })!, /three years/);
  assert.doesNotMatch(say({ holding: 'stock' })!, /exit load/);
  assert.equal(say({ gain: null }), null);
});

test('a fund is counted by what it holds, where its name says so', () => {
  const split = (category: string, name: string, group = 'Index Fund') => fundSplit({ group, category, tracks: null, name }).split;
  assert.deepEqual(split('Index Fund (Hybrid)', 'DSP Nifty SDL Plus G-Sec Jun 2028 30:70 Index Fund'), { equity: 0, debt: 1, gold: 0 });
  assert.deepEqual(split('Index Fund (Hybrid)', 'HDFC Nifty LargeMidcap250 Plus 8-13 yr G-sec 70:30 Index Fund'), { equity: 0.7, debt: 0.3, gold: 0 });
  const fof = (name: string) => split('FoF Domestic', name, 'Fund of Funds');
  assert.equal(fof('Groww Nifty 200 ETF FOF').equity, 1);
  assert.equal(fof('Kotak Income Plus Arbitrage Omni FOF').debt, 1);
  assert.equal(fof('Kotak Gold Silver Passive FOF').gold, 1);
  assert.equal(fof('HDFC Multi-Asset Active FOF').equity, 0.5);
  assert.equal(fof('SBI Dynamic Asset Allocation Active FoF').equity, 0.5); // can't be told: half and half, and it says so
});

test('a bond fund that once lost what it had lent doesn’t pass, and the reason is the loss', () => {
  const kind = { name: null, query: { category: 'Credit Risk', style: 'debt' as const, minAge: 3 } };
  const v = fundVerdict({ ...fund(1), max_drawdown: -73, rolling_3y_beat_pct: 90, rolling_3y_periods: 300, return_3y: 10 }, kind, [], 3, 52);
  assert.equal(v.miss, 'fell');
  assert.match(v.why, /once fell 73\.?0?%/);
});
