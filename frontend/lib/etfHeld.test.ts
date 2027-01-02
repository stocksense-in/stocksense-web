// node --test lib/etfHeld.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Etf } from './etf.ts';
import { allChecks, assetMix, concentration, emptyHoldings, findings, leavingCost, overlaps, parse, rows, sectorShares, setBought, totals, type EtfResult, type FundQuote, type HoldingsState, type StockQuote } from './checkup.ts';
import { etfSplit, etfTag, etfTaxKind, holds, industryOf, quotesFor } from './etfHeld.ts';
import { addEtf, addFund, addStock } from './holdings.ts';
import { longFrom, termOf, yearTax } from './tax.ts';

const etf = (symbol: string, over: Partial<Etf> = {}): Etf => ({
  symbol, name: `${symbol} ETF`, amc: 'AMC', kind: 'shares', group: 'broad', follows: 'Nifty 50', pays_out: false, price: 100, price_date: '2026-12-31',
  gap: { pct: 0.1, date: '2026-12-31', typical: 0.1 }, traded: 5e8, quiet: 0, sessions: 60, return_1y: 5, return_3y: 10, fall: -20, was: [], split: null, ...over,
});
const gold = etf('GOLDBEES', { kind: 'gold', group: null, follows: 'Gold' }), bank = etf('BANKBEES', { group: 'theme', follows: 'Nifty Bank' }), nasdaq = etf('MON100', { kind: 'foreign', group: null, follows: 'Nasdaq 100', gap: { pct: 23, date: '2026-12-31', typical: 15 } });
const quote = (symbol: string, price: number, sector_label: string): StockQuote => ({ symbol, name: symbol, sector: null, sector_label, price });
const own = (...xs: [string, number][]): HoldingsState => xs.reduce((s, [symbol, qty]) => addEtf(s, { symbol, qty, avg: 80 }), emptyHoldings());
const checksOf = (s: HoldingsState, etfs: Record<string, Etf>, stocks: Record<string, StockQuote> = {}, results: EtfResult[] = []) => {
  const rs = rows(s, stocks, {}, etfs);
  return allChecks({ rows: rs, whole: totals(rs, s.cash).whole, gaps: [], complete: true, stocks: [], funds: [], overlaps: overlaps(s, {}, etfs), etfs: results });
};

test('an ETF is kept beside shares and funds, and a list from before there were any loads as it was', () => {
  const old = '{"version":1,"holdings":[{"id":1,"kind":"stock","symbol":"TCS","qty":5,"avg":3200.5,"bought":"2025-01-02"},{"id":4,"kind":"fund","code":7,"name":"F","invested":10,"units":null,"value":12}],"cash":9,"nextId":5}';
  assert.deepEqual(parse(old), JSON.parse(old));
  let s = addEtf(parse(old)!, { symbol: 'niftybees', qty: 10, avg: 250 });
  s = setBought(s, 5, '2026-01-05');
  assert.deepEqual(s.holdings[2], { id: 5, kind: 'etf', symbol: 'NIFTYBEES', qty: 10, avg: 250, bought: '2026-01-05' });
  assert.deepEqual(parse(JSON.stringify(s)), s);
  s = addEtf(s, { symbol: 'NIFTYBEES', qty: 10, avg: 270 });
  assert.deepEqual(s.holdings[2], { id: 5, kind: 'etf', symbol: 'NIFTYBEES', qty: 20, avg: 260 }); // bought on two days now
  assert.equal(addEtf(s, { symbol: 'NIFTYBEES', qty: 1.5, avg: 270 }), s);
});

test('it is worth its units at the market price, and what they hold is said beside it', () => {
  const [r] = rows(own(['MON100', 10]), {}, {}, { MON100: nasdaq });
  assert.deepEqual([r.kind, r.invested, r.value, r.gain], ['etf', 800, 1_000, 200]);
  assert.equal(Math.round(holds(r.value!, 23)), 813);
  assert.equal(rows(own(['MON100', 10]), {}, {})[0].value, null);
});

test('it counts as what it holds', () => {
  const s = own(['NIFTYBEES', 10], ['GOLDBEES', 10], ['LIQUIDBEES', 10], ['MON100', 10], ['HYBRIDETF', 10]);
  const m = assetMix(rows(s, {}, {}, { NIFTYBEES: etf('NIFTYBEES'), GOLDBEES: gold, LIQUIDBEES: etf('LIQUIDBEES', { kind: 'cash', group: null, follows: 'Nifty 1D Rate' }), MON100: nasdaq, HYBRIDETF: etf('HYBRIDETF', { kind: 'mixed', group: null, follows: 'Half and half' }) }), 0);
  assert.deepEqual([m.stocks, m.equityFunds, m.debtFunds, m.gold, m.total], [0, 2_500, 1_500, 1_000, 5_000]);
  assert.match(etfSplit(nasdaq).note!, /foreign/);
});

test('it is never taken for one company, however large', () => {
  const s = addStock(own(['NIFTYBEES', 90]), { symbol: 'INFY', qty: 1, avg: 900 }), stocks = { INFY: quote('INFY', 1_000, 'IT Services') }, etfs = { NIFTYBEES: etf('NIFTYBEES') };
  const c = concentration(rows(s, stocks, {}, etfs));
  assert.deepEqual([c.biggest?.key, c.biggestStock?.key, c.top3Stocks, c.stocks, c.funds], ['NIFTYBEES', 'INFY', 0.1, 1, 1]);
  assert.deepEqual(findings(checksOf(s, etfs, stocks)), []);
  assert.deepEqual(sectorShares(rows(s, stocks, {}, etfs), 10_000).map(x => [x.sector, x.share]), [['IT Services', 0.1]]);
});

test('one of a single industry adds to that industry, alone or beside shares of it', () => {
  const s = addStock(addStock(own(['BANKBEES', 30]), { symbol: 'HDFCBANK', qty: 1, avg: 900 }), { symbol: 'INFY', qty: 6, avg: 900 });
  const stocks = { HDFCBANK: quote('HDFCBANK', 1_000, 'Banking'), INFY: quote('INFY', 1_000, 'IT Services') }, found = checksOf(s, { BANKBEES: bank }, stocks).find(f => f.id === 'sector')!;
  assert.match(found.title, /^40% is in one sector, Banking/);
  assert.match(found.reason, /^BANKBEES, HDFCBANK/);
  const alone = checksOf(own(['BANKBEES', 30], ['GOLDBEES', 10]), { BANKBEES: bank, GOLDBEES: gold }).find(f => f.id === 'sector')!;
  assert.equal(alone.level, 'high');
  assert.equal(industryOf(etf('CPSEETF', { group: 'theme', follows: 'CPSE' })), null); // many industries under one owner
  assert.equal(industryOf(etf('NEXT50', { follows: 'Nifty Bank' })), null); // only a theme
});

test('an ETF and a fund on one index do one job, and so do two gold ETFs', () => {
  const index: FundQuote = { code: 1, name: 'N50 Index', amc: 'A', group: 'Index Fund', category: 'Index Fund (Equity)', tracks: 'NIFTY 50', age_years: 8, min_investment: 100, return_1y: 1, return_3y: 1, return_5y: 1, rolling_3y_beat_pct: null, rolling_3y_periods: null, volatility: 1, max_drawdown: 1, nav: 10, nav_date: '2026-12-31' };
  const s = addFund(own(['NIFTYBEES', 1], ['GOLDBEES', 1], ['SBIGOLD', 1], ['BANKBEES', 1]), { code: 1, name: 'N50 Index', invested: 100, units: 10, value: null }), etfs = { NIFTYBEES: etf('NIFTYBEES'), GOLDBEES: gold, SBIGOLD: { ...gold, symbol: 'SBIGOLD' }, BANKBEES: bank };
  assert.deepEqual(overlaps(s, { 1: index }, etfs).map(o => [o.ids, o.job, o.etfs]), [[[1, 5], 'NIFTY 50', 1], [[2, 3], 'Gold', 2]]);
  const said = checksOf(own(['GOLDBEES', 1], ['SBIGOLD', 1]), etfs).find(f => f.id.startsWith('overlap'))!;
  assert.match(`${said.title} ${said.reason}`, /^Two of your ETFs do the same job .*follow the price of gold/);
});

test('a price far from what it holds, few buyers, and one that is gone are worth a look', () => {
  const s = own(['MON100', 10], ['TINY', 1], ['GONE', 1]), etfs = { MON100: nasdaq, TINY: etf('TINY', { follows: 'Nifty 500' }) };
  const f = checksOf(s, etfs, {}, [{ id: 1, kind: 'foreign', gap: nasdaq.gap, ease: 'easy' }, { id: 2, kind: 'shares', gap: { pct: 1.9, date: '2026-12-31' }, ease: 'hard' }, { id: 3, kind: null, gap: null, ease: null, closed: '2026-04-28' }]).filter(x => x.id.startsWith('etf'));
  assert.deepEqual(f.map(x => x.id), ['etf-gap-1', 'etf-ease-2', 'etf-closed-3']);
  assert.match(f[0].title, /MON100 ETF was priced 23% above what it holds/);
  assert.match(f[0].reason, /₹190/); // 1,000 less 813, to two figures
  for (const x of f) assert.doesNotMatch(`${x.title} ${x.reason} ${x.usually}`, /\b(best|recommend|you should|sell now|buy now)\b/i);
});

test('tax follows what it holds: shares, listed gold and foreign, bonds; and where that can’t be told, nothing is worked out', () => {
  assert.deepEqual([etf('A'), gold, { kind: 'silver' as const, follows: 'Silver' }, nasdaq, { kind: 'bonds' as const, follows: 'G-Sec' }, { kind: 'cash' as const, follows: 'Rate' }].map(etfTaxKind), ['equity', 'listed', 'listed', 'listed', 'listedDebt', 'listedDebt']);
  assert.deepEqual([etfTaxKind({ kind: 'mixed', follows: 'x' }), etfTaxKind({ kind: 'shares', follows: 'Nifty REITs & Realty' }), etfTag({ kind: 'mixed', follows: 'x' })], [null, null, 'unsure']);
  // Twelve months on the exchange, not twenty-four; no free part; the income rate before that.
  assert.equal(longFrom('2026-01-10', 'listed', '2026-12-31'), '2027-01-11');
  // A bond ETF from before April 2023 is listed, so 12 months are enough; a debt fund of the same day needs 24. Since then neither is ever long-term.
  assert.deepEqual([longFrom('2023-03-31', 'listedDebt', '2026-12-31'), longFrom('2023-03-31', 'debt', '2026-12-31')], ['2024-04-01', '2025-04-01']);
  assert.deepEqual([termOf('2023-03-31', '2024-12-31', 'listedDebt'), termOf('2023-03-31', '2024-12-31', 'debt')], ['long', 'short']);
  for (const k of ['listedDebt', 'debt'] as const) assert.deepEqual([longFrom('2023-04-01', k, '2026-12-31'), termOf('2023-04-01', '2026-12-31', k)], [null, 'short']);
  assert.equal(yearTax([{ kind: 'listedDebt', term: 'long', gain: 1_000 }], 30, '2026-12-31').tax, 130);
  assert.match(leavingCost({ holding: 'etf', gain: 500, kind: 'listedDebt', range: null })!, /since April 2023\. On units from before that it is 12\.5%, once held over a year\b/);
  assert.doesNotMatch(leavingCost({ holding: 'fund', gain: 500, kind: 'debt', range: null })!, /units from before/);
  assert.equal(longFrom('2026-01-10', 'other', '2026-12-31'), '2028-01-11');
  assert.equal(yearTax([{ kind: 'listed', term: 'long', gain: 1_000 }], 30, '2026-12-31').tax, 130);
  assert.equal(yearTax([{ kind: 'listed', term: 'short', gain: 1_000 }], 30, '2026-12-31').tax, 312);
  assert.match(leavingCost({ holding: 'etf', gain: 500, kind: 'listed', range: null })!, /12\.5% if you held it over a year\b.*no exit load/);
});

test('an earlier symbol finds its ETF', () => {
  const list = [etf('SBIGOLD', { was: ['SETFGOLD'] }), etf('NIFTYBEES')], got = quotesFor(['SETFGOLD', 'NIFTYBEES', 'NOPE'], list);
  assert.deepEqual([got.SETFGOLD?.symbol, got.NIFTYBEES?.symbol, got.NOPE], ['SBIGOLD', 'NIFTYBEES', null]);
});

test('every ETF on NSE is counted as something', () => {
  const all: { etfs: Etf[] } = JSON.parse(readFileSync(new URL('../../backend/data/etfs.json', import.meta.url), 'utf8'));
  assert.ok(all.etfs.length > 300);
  for (const e of all.etfs) {
    const { split } = etfSplit(e);
    assert.equal(split.equity + split.debt + split.gold, 1, e.symbol);
    // Few enough to say so to the person; more would mean the kinds have changed.
    if (e.kind !== 'mixed' && !/REIT/.test(e.follows ?? '')) assert.ok(etfTaxKind(e), e.symbol);
  }
});
