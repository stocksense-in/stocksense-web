// node --test lib/paper.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  affordable, applyActions, applyStops, boughtAfter, dayOf, inPriceTime, spellOf, dividendsOf, benchmarkSince, buy, buyFund, charges, fundsAsOf, compareSameDay, fundStamp, fundWorth, historyRange,
  markFunds, MAX_TRADES, missions, newPortfolio, parse, placeAll, pricedTotal, sell, sellFund, STARTERS, stopPrice, tradeCount,
  tradesCsv, unitsFor, valuation, valueHistory,
} from './paper.ts';

const T0 = new Date('2026-12-01T05:00:00Z');
const later = (days: number) => new Date(T0.getTime() + days * 86_400_000);

function must<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  assert.ok(r.ok, JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
}

test('charges on a ₹1 lakh delivery trade', () => {
  const b = charges('BUY', 100_000);
  assert.equal(b.stt, 100);
  assert.equal(b.stamp, 15);
  assert.equal(b.dp, 0);
  assert.ok(b.total > 117 && b.total < 119, String(b.total));
  const s = charges('SELL', 100_000);
  assert.equal(s.stamp, 0);
  assert.equal(s.dp, 15.93);
  assert.ok(s.total > s.stt + s.dp);
});

test('buying spends price and charges, and averages a second buy', () => {
  let p = newPortfolio(T0);
  p = must(buy(p, { symbol: 'tcs', name: 'TCS', sector: 'IT', qty: 10, price: 2500, stopPct: 8 }, T0)).portfolio;
  assert.equal(p.positions[0].symbol, 'TCS');
  assert.equal(p.cash, 100_000 - 25_000 - charges('BUY', 25_000).total);
  p = must(buy(p, { symbol: 'TCS', qty: 10, price: 2300 }, later(1))).portfolio;
  assert.equal(p.positions.length, 1);
  assert.equal(p.positions[0].qty, 20);
  assert.equal(p.positions[0].avgCost, 2400);
  assert.equal(p.positions[0].stopPct, 8); // kept when the second order doesn't set one
  assert.equal(p.positions[0].openedAt, '2026-12-01');
  assert.equal(p.trades.length, 2);
});

test('orders that cannot be placed say why', () => {
  const p = newPortfolio(T0);
  assert.match((buy(p, { symbol: 'X', qty: 1000, price: 500 }, T0) as { error: string }).error, /Not enough cash/);
  assert.match((buy(p, { symbol: 'X', qty: 1.5, price: 10 }, T0) as { error: string }).error, /whole number/);
  assert.match((buy(p, { symbol: 'X', qty: 1, price: 0 }, T0) as { error: string }).error, /No price/);
  assert.match((buy(p, { symbol: 'X', qty: 1, price: 10, stopPct: 120 }, T0) as { error: string }).error, /stop loss/);
  assert.match((sell(p, 'X', 1, 10, T0) as { error: string }).error, /don't hold/);
});

test('selling realises profit after every charge, part or all of a position', () => {
  let p = must(buy(newPortfolio(T0), { symbol: 'INFY', qty: 10, price: 1500 }, T0)).portfolio;
  const paid = p.positions[0].buyCharges;
  const half = must(sell(p, 'INFY', 4, 1600, later(5)));
  assert.equal(half.trade.pnl, Math.round((4 * 100 - charges('SELL', 6400).total - paid * 0.4) * 100) / 100);
  p = half.portfolio;
  assert.equal(p.positions[0].qty, 6);
  p = must(sell(p, 'INFY', 6, 1400, later(6))).portfolio;
  assert.equal(p.positions.length, 0);
  assert.match((sell(must(buy(p, { symbol: 'A', qty: 1, price: 10 }, T0)).portfolio, 'A', 2, 10, T0) as { error: string }).error, /hold 1 shares/);
  // cash ends where the round trips leave it: start + realised profit
  const v = valuation(p, {});
  assert.equal(Math.round(p.cash * 100) / 100, Math.round((100_000 + v.realised) * 100) / 100);
});

test('a stop sells at the latest price once it falls to the stop, even below it', () => {
  let p = must(buy(newPortfolio(T0), { symbol: 'A', sector: 'Auto', qty: 10, price: 100, stopPct: 10 }, T0)).portfolio;
  p = must(buy(p, { symbol: 'B', sector: 'Bank', qty: 10, price: 100 }, T0)).portfolio; // no stop
  assert.equal(stopPrice(p.positions[0]), 90);
  const calm = applyStops(p, { A: 91, B: 50 }, later(1));
  assert.equal(calm.hit.length, 0);
  const gap = applyStops(p, { A: 85, B: 50 }, later(2));
  assert.deepEqual(gap.hit.map(t => [t.symbol, t.price, t.reason]), [['A', 85, 'stop']]);
  assert.deepEqual(gap.portfolio.positions.map(x => x.symbol), ['B']);
  assert.equal(applyStops(p, { A: null, B: 50 }, later(2)).hit.length, 0); // no price, no sale
});

test('valuation waits for every price and counts the return against the start', () => {
  const p = must(buy(newPortfolio(T0), { symbol: 'A', qty: 100, price: 100 }, T0)).portfolio;
  assert.equal(valuation(p, {}).total, null);
  const v = valuation(p, { A: 110 });
  assert.equal(v.market, 11_000);
  assert.equal(v.unrealised, 1000);
  assert.ok(v.returnPct! > 0.98 && v.returnPct! < 1.0);
});

test('NIFTY 50 since the start: from the last close before it', () => {
  const day = (d: string, close: number) => ({ t: Date.parse(d + 'T10:00:00Z') / 1000, close });
  const pts = [day('2026-11-28', 100), day('2026-11-30', 110), day('2026-12-01', 120), day('2026-12-05', 132)];
  assert.equal(benchmarkSince(pts, '2026-12-01T05:00:00Z')!.toFixed(6), '20.000000'); // 30 Nov's close is the base
  assert.equal(benchmarkSince(pts, '2026-11-01T00:00:00Z'), null); // history doesn't reach back
  assert.equal(benchmarkSince(pts, '2026-12-05T12:00:00Z'), null); // nothing has closed since
});

// Daily bars as the API stamps them: at the 09:15 IST open of the session they close.
const bar = (d: string, close: number) => ({ t: Date.parse(d + 'T03:45:00Z') / 1000, close });
const ist = (d: string, hhmm: string) => new Date(`${d}T${hhmm}:00+05:30`);

test('NIFTY 50 since the start counts a day only once it has closed', () => {
  const pts = [bar('2026-11-30', 100), bar('2026-12-01', 120)];
  assert.equal(benchmarkSince(pts, ist('2026-12-01', '10:30').toISOString())!.toFixed(6), '20.000000'); // 1 Dec still open
  assert.equal(benchmarkSince(pts, ist('2026-12-01', '16:00').toISOString()), null); // after 1 Dec's close
});

test('portfolio value by day, rebuilt from the trade log, beside NIFTY 50', () => {
  const p1 = must(buy(newPortfolio(ist('2026-12-01', '10:30')), { symbol: 'A', qty: 10, price: 100 }, ist('2026-12-01', '10:30'))).portfolio;
  const p2 = must(sell(p1, 'A', 10, 105, ist('2026-12-02', '16:00'))).portfolio; // after 2 Dec's close
  const p3 = must(buy(p2, { symbol: 'B', qty: 5, price: 200 }, ist('2026-12-03', '09:30'))).portfolio;
  const closes = {
    A: [bar('2026-11-30', 100), bar('2026-12-01', 110), bar('2026-12-02', 105), bar('2026-12-03', 120)],
    B: [bar('2026-12-02', 190), bar('2026-12-03', 210)],
  };
  const nifty = [bar('2026-11-30', 20_000), bar('2026-12-01', 20_200), bar('2026-12-02', 20_000), bar('2026-12-03', 20_400)];
  const r2 = (x: number) => Math.round(x * 100) / 100;

  const h = valueHistory(p3, closes, nifty, ist('2026-12-04', '09:00'));
  assert.deepEqual(h.map(d => d.value), [100_000, r2(p1.cash + 1100), r2(p1.cash + 1050), r2(p3.cash + 1050)]);
  assert.deepEqual(h.map(d => d.nifty), [100_000, 101_000, 100_000, 102_000]); // base: 30 Nov, the close before the trade
  assert.equal(h[0].t, ist('2026-12-01', '10:30').getTime() / 1000);
  assert.equal(h[1].t, ist('2026-12-01', '15:30').getTime() / 1000);

  // 3 Dec hasn't closed yet; before 1 Dec's close there is only the start
  assert.equal(valueHistory(p3, closes, nifty, ist('2026-12-03', '12:00')).length, 3);
  assert.equal(valueHistory(p3, closes, nifty, ist('2026-12-01', '12:00')).length, 1);
  assert.deepEqual(valueHistory(newPortfolio(T0), closes, nifty, later(9)), []);

  // a day with no close for a held stock is left out; no NIFTY history, no comparison
  const gap = valueHistory(p3, { ...closes, A: closes.A.filter(x => x.close !== 110) }, null, ist('2026-12-04', '09:00'));
  assert.deepEqual(gap.map(d => d.value), [100_000, r2(p1.cash + 1050), r2(p3.cash + 1050)]);
  assert.ok(gap.every(d => d.nifty == null));

  // a trimmed log starts from what was held before its oldest trade
  const trimmed = valueHistory({ ...p3, trades: p3.trades.slice(1) }, closes, nifty, ist('2026-12-04', '09:00'));
  assert.equal(trimmed.length, 2);
  assert.ok(Math.abs(trimmed[0].value - (p1.cash + 1050)) < 0.02, String(trimmed[0].value));
  assert.equal(trimmed[1].value, r2(p3.cash + 1050));
});

test('the trade log as CSV, escaping commas and quotes', () => {
  let p = must(buy(newPortfolio(T0), { symbol: 'M&M', qty: 3, price: 2500.5 }, ist('2026-12-01', '10:30'))).portfolio;
  p = must(sell(p, 'M&M', 3, 2400, ist('2026-12-02', '09:05'), 'stop')).portfolio;
  const csv = tradesCsv(p.trades);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'Date (IST),Side,Symbol,Qty,Price (INR),Charges (INR),Profit after charges (INR),Reason');
  assert.equal(lines[1], `2026-12-01 10:30,BUY,M&M,3,2500.5,${p.trades[0].charges},,Order`);
  assert.equal(lines[2], `2026-12-02 09:05,SELL,M&M,3,2400,${p.trades[1].charges},${p.trades[1].pnl},Stop loss`);
  assert.equal(lines[3], '');
  assert.ok(p.trades[1].pnl! < 0);
  const odd = tradesCsv([{ ...p.trades[0], symbol: 'A,"B"\nC' }]).split('\r\n')[1];
  assert.ok(odd.startsWith('2026-12-01 10:30,BUY,"A,""B""\nC",3,'), odd);
  assert.equal(tradesCsv([]), 'Date (IST),Side,Symbol,Qty,Price (INR),Charges (INR),Profit after charges (INR),Reason\r\n');
});

test('missions follow the portfolio', () => {
  let p = newPortfolio(T0);
  const sectors = ['IT', 'Bank', 'Auto', 'Pharma'];
  for (const [i, s] of sectors.entries()) {
    p = must(buy(p, { symbol: `S${i}`, sector: s, qty: 10, price: 2000, stopPct: 10 }, T0)).portfolio;
  }
  const prices = { S0: 2000, S1: 2000, S2: 2000, S3: 2000 };
  const done = (now: Date) => missions(p, prices, now).filter(m => m.done).map(m => m.id);
  assert.deepEqual(done(later(1)), ['first-trade', 'stops', 'diversify', 'sizing']);
  assert.ok(done(later(31)).includes('patience'));
});

test('a damaged save is ignored', () => {
  assert.equal(parse(null), null);
  assert.equal(parse('{not json'), null);
  assert.equal(parse('{"version":2}'), null);
  assert.equal(parse(JSON.stringify(newPortfolio(T0)))!.cash, 100_000);
});

test('the three starter companies are in three sectors', () => {
  assert.equal(STARTERS.length, 3);
  assert.equal(new Set(STARTERS.map(s => s.sector)).size, 3);
});

test('affordable leaves room for the charges, and buy() agrees', () => {
  assert.equal(affordable(8200, 1115), 7);
  assert.equal(affordable(1000, 100), 9); // 10 would need ₹1,000 and the charges
  assert.equal(affordable(50, 100), 0);
  assert.equal(affordable(1000, 0), 0);
  const p = newPortfolio(T0);
  const n = affordable(p.cash, 333.35);
  assert.ok(buy(p, { symbol: 'A', qty: n, price: 333.35 }, T0).ok);
  assert.ok(!buy(p, { symbol: 'A', qty: n + 1, price: 333.35 }, T0).ok);
});

test('a missing price leaves that holding out of the total and names it', () => {
  const a = buy(newPortfolio(T0), { symbol: 'A', qty: 10, price: 100 }, T0);
  assert.ok(a.ok);
  const b = buy(a.portfolio, { symbol: 'B', qty: 5, price: 200 }, T0);
  assert.ok(b.ok);
  const p = b.portfolio;
  const part = pricedTotal(p, { A: 110 });
  assert.equal(part.total, Math.round((p.cash + 1100) * 100) / 100);
  assert.deepEqual(part.without.map(x => x.symbol), ['B']);
  const all = { A: 110, B: 190 };
  assert.equal(pricedTotal(p, all).total, valuation(p, all).total);
  assert.deepEqual(pricedTotal(p, all).without, []);
});

test('the history asked for reaches back before the first trade', () => {
  const at = T0.toISOString();
  assert.deepEqual([1, 30, 200, 400].map(d => historyRange(at, later(d))), ['1mo', '6mo', '1y', '5y']);
});

// ── mutual funds ────────────────────────────────────────────────────────────

const LIQUID = { code: 119568, name: 'A Liquid Fund', category: 'Liquid', nav: 3734.35, navDate: '2026-11-30' };
const INDEX = { code: 120716, name: 'An Index Fund, "Direct"', category: 'Index Fund (Equity)', nav: 181.24, navDate: '2026-11-30' };
const round2 = (x: number) => Math.round(x * 100) / 100;

test('buying a fund: stamp duty comes out of the amount, the rest becomes units at that NAV', () => {
  assert.equal(fundStamp(100_000), 5); // 0.005% of the ₹99,995 that buys units
  const r = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 40_000 }, T0));
  const f = r.portfolio.funds![0];
  assert.equal(r.trade.charges, 2);
  assert.equal(r.portfolio.cash, 60_000);
  assert.equal(f.cost, 39_998);
  assert.equal(f.units, Math.round(39_998 / 181.24 * 1e6) / 1e6);
  assert.equal(r.trade.navDate, '2026-11-30');
  // nothing goes missing: cash, holding and charges make the starting amount, to the paisa
  assert.equal(round2(r.portfolio.cash + fundWorth(f) + r.trade.charges), 100_000);
  assert.deepEqual(r.portfolio.trades, []);
  assert.deepEqual(r.portfolio.positions, []);
});

test('a second fund buy adds units, and a newer NAV already seen is the one used', () => {
  let p = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 10_000 }, T0)).portfolio;
  p = markFunds(p, { [INDEX.code]: { nav: 190, nav_date: '2026-12-01' } });
  const r = must(buyFund(p, { ...INDEX, amount: 5_000 }, later(1))); // an older list says 181.24
  assert.equal(r.trade.nav, 190);
  assert.equal(r.trade.navDate, '2026-12-01');
  const f = r.portfolio.funds![0];
  assert.equal(r.portfolio.funds!.length, 1);
  assert.equal(f.cost, round2(10_000 - 0.5 + 5_000 - 0.25));
  assert.ok(Math.abs(f.units - (9_999.5 / 181.24 + 4_999.75 / 190)) < 1e-5);
  assert.equal(f.openedAt, '2026-12-01');
});

test('selling part and then all of a fund ends at the start plus what was made', () => {
  let p = must(buyFund(newPortfolio(T0), { ...LIQUID, amount: 50_000 }, T0)).portfolio;
  p = markFunds(p, { [LIQUID.code]: { nav: 3800, nav_date: '2026-12-08' } });
  const f = p.funds![0];
  const part = must(sellFund(p, LIQUID.code, unitsFor(f, 20_000), later(8)));
  assert.ok(Math.abs(part.trade.amount - 20_000) < 0.01, String(part.trade.amount));
  assert.equal(part.trade.charges, 0);
  assert.ok(part.trade.pnl! > 0);
  const rest = part.portfolio.funds![0];
  assert.equal(unitsFor(rest, 1e9), rest.units); // asking for more than it is worth is all of it
  const all = must(sellFund(part.portfolio, LIQUID.code, rest.units, later(9))).portfolio;
  assert.deepEqual(all.funds, []);
  assert.equal(all.cash, round2(100_000 + valuation(all, {}).realised));
  assert.equal(valuation(all, {}).total, all.cash);
});

test('fund orders that cannot be placed say why', () => {
  const p = newPortfolio(T0);
  const why = (r: { ok: boolean }) => (r as { error: string }).error;
  assert.match(why(buyFund(p, { ...INDEX, amount: 100_001 }, T0)), /Not enough cash/);
  assert.match(why(buyFund(p, { ...INDEX, amount: 99 }, T0)), /₹100 or more/);
  assert.match(why(buyFund(p, { ...INDEX, amount: NaN }, T0)), /₹100 or more/);
  assert.match(why(buyFund(p, { ...INDEX, amount: 500, nav: 0 }, T0)), /No value/);
  assert.match(why(sellFund(p, 1, 1, T0)), /don't hold/);
  const held = must(buyFund(p, { ...INDEX, amount: 1_000 }, T0)).portfolio;
  assert.match(why(sellFund(held, INDEX.code, 6, T0)), /You hold 5\.517 units/);
  assert.match(why(sellFund(held, INDEX.code, 0, T0)), /how much/);
});

test('NAVs only move forward, and nothing changes when none is newer', () => {
  const p = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 1_000 }, T0)).portfolio;
  assert.equal(markFunds(p, { [INDEX.code]: { nav: 150, nav_date: '2026-11-20' } }), p);
  assert.equal(markFunds(p, { [INDEX.code]: null }), p);
  assert.equal(markFunds(p, { [INDEX.code]: { nav: 181.24, nav_date: '2026-11-30' } }), p);
  const old = newPortfolio(T0);
  assert.equal(markFunds(old, {}), old);
  const moved = markFunds(p, { [INDEX.code]: { nav: 200, nav_date: '2026-12-02' } });
  assert.deepEqual(fundsAsOf(moved), { from: '2026-12-02', to: '2026-12-02' });
  assert.equal(fundsAsOf(old), null);
});

test('totals count funds even where only share prices are passed, as the classic page does', () => {
  let p = must(buy(newPortfolio(T0), { symbol: 'A', sector: 'Auto', qty: 100, price: 100 }, T0)).portfolio;
  p = must(buyFund(p, { ...INDEX, amount: 40_000 }, T0)).portfolio;
  const fees = charges('BUY', 10_000).total + 2;
  const v = valuation(p, { A: 100 });
  assert.equal(v.total, round2(100_000 - fees)); // only the charges are gone
  assert.equal(v.charges, round2(fees));
  assert.equal(v.funds, 39_998);
  assert.equal(v.market, 49_998);
  assert.equal(round2(v.unrealised!), 0);
  assert.equal(valuation(p, {}).total, null); // a share without a price still holds the total back
  assert.equal(pricedTotal(p, {}).total, round2(p.cash + 39_998));
  // Share orders, and safety sales, leave the funds as they are.
  const sold = must(sell(p, 'A', 100, 90, later(1))).portfolio;
  assert.deepEqual(sold.funds, p.funds);
  assert.deepEqual(sold.fundTrades, p.fundTrades);
  assert.deepEqual(parse(JSON.stringify(sold)), sold);
});

test('a portfolio saved before funds existed loads and trades exactly as before', () => {
  const saved = '{"version":1,"startedAt":"2026-11-12T05:00:00.000Z","startCash":100000,"cash":88988.05,"positions":[{"symbol":"INFY","name":"Infosys","sector":"IT Services","qty":10,"avgCost":1100,"buyCharges":11.95,"stopPct":8,"openedAt":"2026-11-12"}],"trades":[{"id":1,"at":"2026-11-12T05:00:00.000Z","symbol":"INFY","side":"BUY","qty":10,"price":1100,"charges":11.95,"reason":"order","pnl":null}],"nextId":2}';
  const p = parse(saved)!;
  assert.equal(JSON.stringify(p), saved);
  assert.equal(valuation(p, { INFY: 1115 }).total, 100_138.05);
  assert.equal(valuation(p, { INFY: 1115 }).funds, 0);
  assert.equal(tradeCount(p), 1);
  const next = must(buy(p, { symbol: 'INFY', qty: 1, price: 1115 }, later(0))).portfolio;
  assert.ok(!('funds' in next) && !('fundTrades' in next)); // nothing is added until a fund is bought
  assert.equal(missions(p, { INFY: 1115 }, later(20)).filter(m => m.done).map(m => m.id).join(), 'first-trade,stops,patience');
  assert.equal(tradesCsv(p.trades), tradesCsv(p.trades, []));
});

test('a save with damaged funds is ignored like any other damage', () => {
  const p = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 1_000 }, T0)).portfolio;
  assert.deepEqual(parse(JSON.stringify(p)), p);
  assert.equal(parse(JSON.stringify({ ...p, funds: 'x' })), null);
  assert.equal(parse(JSON.stringify({ ...p, funds: [{ code: 1, name: 'x' }] })), null);
  assert.equal(parse(JSON.stringify({ ...p, fundTrades: {} })), null);
});

test('a save with a damaged share, trade or date is ignored, and the page opens', () => {
  const p = must(buy(must(buyFund(newPortfolio(T0), { ...INDEX, amount: 1_000 }, T0)).portfolio, { symbol: 'A', qty: 2, price: 100 }, T0)).portfolio;
  assert.deepEqual(parse(JSON.stringify(p)), p);
  const [x] = p.positions, [t] = p.trades, [f] = p.fundTrades!;
  const damaged: object[] = [
    ...[null, 'x', {}, { ...x, symbol: 5 }, { ...x, name: { a: 1 } }, { ...x, qty: '2' }, { ...x, avgCost: null }, { ...x, openedAt: 'someday' }, { ...x, stopPct: 'x' }].map(y => ({ positions: [x, y] })),
    ...[null, {}, { ...t, price: null }, { ...t, at: 'someday' }, { ...t, symbol: null }, { ...t, pnl: 'x' }].map(y => ({ trades: [y] })),
    { funds: [{ ...p.funds![0], category: [] }] }, { fundTrades: [null] }, { fundTrades: [{ ...f, at: null }] }, { applied: [null] }, { startedAt: 'someday' }, { startCash: null }, { nextId: 'x' },
  ];
  for (const d of damaged) assert.equal(parse(JSON.stringify({ ...p, ...d })), null, JSON.stringify(d));
});

test('several orders are placed together or not at all', () => {
  const shares = { is: 'shares' as const, symbol: 'A', name: 'A Ltd', qty: 10, price: 100, stopPct: null };
  const p = newPortfolio(T0);
  const r = must(placeAll(p, [{ is: 'fund', ...INDEX, amount: 60_000 }, { is: 'fund', ...LIQUID, amount: 30_000 }, shares], T0));
  assert.equal(r.portfolio.funds!.length, 2);
  assert.equal(r.portfolio.positions.length, 1);
  assert.deepEqual([...r.portfolio.fundTrades!, ...r.portfolio.trades].map(t => t.id), [1, 2, 3]);
  const no = placeAll(p, [{ is: 'fund', ...INDEX, amount: 60_000 }, { is: 'fund', ...LIQUID, amount: 60_000 }], T0);
  assert.match((no as { error: string }).error, /A Liquid Fund: Not enough cash/);
  assert.equal(p.cash, 100_000);
  assert.equal(placeAll(p, [], T0).ok, false);
});

test('value by day counts funds at the last NAV known by then', () => {
  const start = ist('2026-12-01', '10:30');
  let p = must(buyFund(newPortfolio(start), { ...INDEX, amount: 50_000 }, start)).portfolio;
  p = must(buy(p, { symbol: 'A', qty: 10, price: 100 }, start)).portfolio;
  p = markFunds(p, { [INDEX.code]: { nav: 200, nav_date: '2026-12-03' } });
  const units = p.funds![0].units;
  const closes = { A: [bar('2026-11-30', 100), bar('2026-12-01', 100), bar('2026-12-02', 110), bar('2026-12-03', 110)] };
  const nifty = [bar('2026-11-30', 20_000), bar('2026-12-01', 20_000), bar('2026-12-02', 20_200), bar('2026-12-03', 20_400)];
  const at = (nav: number, share: number) => round2(p.cash + units * nav + 10 * share);
  const end = ist('2026-12-04', '09:00');
  const withNavs = valueHistory(p, closes, nifty, end, { [INDEX.code]: [{ date: '2026-11-27', nav: 180 }, { date: '2026-12-02', nav: 190 }] });
  assert.deepEqual(withNavs.map(d => d.value), [100_000, at(181.24, 100), at(190, 110), at(200, 110)]);
  // Without the NAVs (the classic page) the days still draw, from the NAVs the portfolio has seen itself.
  assert.deepEqual(valueHistory(p, closes, nifty, end).map(d => d.value), [100_000, at(181.24, 100), at(181.24, 110), at(200, 110)]);
  assert.equal(valueHistory(p, closes, nifty, end).at(-1)!.value, valuation(p, { A: 110 }).total);
});

test('with funds, NIFTY 50 is compared up to the day the funds are valued', () => {
  const start = ist('2026-12-01', '10:30');
  let p = must(buyFund(newPortfolio(start), { ...INDEX, amount: 100_000 }, start)).portfolio;
  const nifty = [bar('2026-11-30', 20_000), bar('2026-12-01', 20_100), bar('2026-12-02', 20_200), bar('2026-12-03', 19_000)];
  const compare = () => compareSameDay(p, nifty, valueHistory(p, {}, nifty, ist('2026-12-04', '09:00')));
  assert.equal(compare(), null); // still at the NAV of 30 Nov, before the start
  p = markFunds(p, { [INDEX.code]: { nav: 181.24 * 1.02, nav_date: '2026-12-02' } });
  const c = compare()!;
  assert.equal(c.day, '2026-12-02'); // not 3 Dec, when NIFTY 50 fell and the funds had no value yet
  assert.equal(c.nifty.toFixed(4), '1.0000');
  assert.ok(Math.abs(c.mine - 1.995) < 0.001, String(c.mine));
  p = markFunds(p, { [INDEX.code]: { nav: 175, nav_date: '2026-12-04' } }); // newer than NIFTY 50's last close
  assert.equal(compare()!.day, '2026-12-03');
  assert.equal(compareSameDay(newPortfolio(start), nifty, []), null);
});

test('both logs share one limit, and history still adds up after the oldest are dropped', () => {
  let p = must(buyFund(newPortfolio(ist('2026-12-01', '10:30'), 1e7), { ...INDEX, amount: 50_000 }, ist('2026-12-01', '10:30'))).portfolio;
  for (let i = 0; i < MAX_TRADES; i++) p = must(i % 2 ? sell(p, 'A', 1, 100, ist('2026-12-02', '10:00')) : buy(p, { symbol: 'A', qty: 1, price: 100 }, ist('2026-12-02', '10:00'))).portfolio;
  assert.equal(p.fundTrades!.length + p.trades.length, MAX_TRADES);
  assert.equal(p.fundTrades!.length, 0);
  assert.equal(tradeCount(p), MAX_TRADES);
  const h = valueHistory(p, { A: [bar('2026-12-01', 100), bar('2026-12-02', 100)] }, null, ist('2026-12-03', '09:00'));
  assert.equal(h.at(-1)!.value, valuation(p, {}).total);
});

test('habits stay about companies when the portfolio holds funds', () => {
  let p = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 50_000 }, T0)).portfolio;
  const by = (now: Date) => Object.fromEntries(missions(p, {}, now).map(m => [m.id, m]));
  assert.equal(by(later(1))['first-trade'].done, false); // "Buy your first shares"
  assert.equal(by(later(1))['first-trade'].progress, 'No shares bought yet');
  assert.equal(by(later(1)).stops.done, false);
  assert.equal(by(later(1)).diversify.progress, '0/3 sectors');
  assert.equal(by(later(1)).sizing.progress, 'No shares held');
  assert.equal(by(later(31)).patience.done, true); // a fund is a position too
  p = must(sellFund(p, INDEX.code, 1, later(2))).portfolio;
  assert.equal(by(later(2)).close.done, true);
});

test('the CSV lists fund trades among the shares, with the day of the NAV', () => {
  let p = must(buyFund(newPortfolio(T0), { ...INDEX, amount: 1_000 }, ist('2026-12-01', '10:30'))).portfolio;
  p = must(buy(p, { symbol: 'A', qty: 1, price: 100 }, ist('2026-12-01', '10:31'))).portfolio;
  const lines = tradesCsv(p.trades, p.fundTrades).split('\r\n');
  assert.equal(lines[0], 'Date (IST),Side,Symbol or fund,Shares or units,Price or NAV (INR),Charges (INR),Profit after charges (INR),Reason,NAV date');
  assert.equal(lines[1], `2026-12-01 10:30,BUY,"An Index Fund, ""Direct""",${p.fundTrades![0].units},181.24,0.05,,Order,2026-11-30`);
  assert.ok(lines[2].endsWith(',,Order,'));
});

// ── splits, bonuses and dividends ──
const act = (ex_date: string, x: Partial<{ shares: number; dividend: number; other: string }>) => ({ ex_date, shares: null, dividend: null, other: null, subject: '', ...x });
const at = (price: number, day: string) => ({ A: { price, day } });
const tenAt800 = (now = ist('2026-12-14', '16:00')) => must(buy(newPortfolio(now), { symbol: 'A', name: 'A Ltd', qty: 10, price: 800, stopPct: 8, priceDay: '2026-12-14' }, now)).portfolio;

test('a 1:1 bonus doubles the shares, halves what each cost, and is never a safety sale', () => {
  const p = tenAt800(), bonus = { A: [act('2026-12-18', { shares: 2 })] };
  assert.equal(applyStops(p, { A: 401 }, later(20)).hit.length, 1); // what used to happen
  assert.equal(applyActions(p, bonus, at(802, '2026-12-17')).portfolio, p); // the day before: nothing yet
  const r = applyActions(p, bonus, at(401, '2026-12-18'));
  assert.deepEqual([r.portfolio.positions[0].qty, r.portfolio.positions[0].avgCost, r.portfolio.cash], [20, 400, p.cash]);
  assert.deepEqual([r.came[0].before, r.came[0].added, r.came[0].cash], [10, 10, 0]);
  assert.equal(applyStops(r.portfolio, { A: 401 }, later(20), r.unsure).hit.length, 0);
  assert.equal(applyActions(r.portfolio, bonus, at(401, '2026-12-21')).portfolio, r.portfolio); // once only
  assert.deepEqual(parse(JSON.stringify(r.portfolio)), r.portfolio);
});

test('a part share is paid in cash, and the value is the same before and after', () => {
  const p = must(buy(newPortfolio(T0), { symbol: 'A', qty: 5, price: 300, priceDay: '2026-12-01' }, T0)).portfolio;
  const r = applyActions(p, { A: [act('2026-12-10', { shares: 1.5 })] }, at(200, '2026-12-10'));
  assert.deepEqual([r.portfolio.positions[0].qty, r.came[0].part, r.came[0].cash], [7, 0.5, 100]);
  assert.equal(valuation(r.portfolio, { A: 200 }).total, valuation(p, { A: 300 }).total);
  assert.equal(Math.round(r.portfolio.positions[0].avgCost * 100) / 100, 200);
});

test('shares merged ten into one: fewer whole shares, and none at all from a small holding', () => {
  const merge = { A: [act('2026-12-18', { shares: 0.1 })] };
  const one = applyActions(tenAt800(), merge, at(8000, '2026-12-18'));
  assert.deepEqual([one.portfolio.positions[0].qty, one.came[0].added], [1, -9]);
  const small = must(sell(tenAt800(), 'A', 5, 800, ist('2026-12-15', '16:00'))).portfolio;
  const none = applyActions(small, merge, at(8000, '2026-12-18'));
  assert.deepEqual([none.portfolio.positions.length, none.came[0].cash], [0, 4000]);
});

test('a dividend is paid on the shares held before the ex-date only', () => {
  const div = { A: [act('2026-12-18', { dividend: 5 })] };
  let p = tenAt800();
  // Bought at 10:00 on the ex-date at the price of the day before: that price still had the dividend in it.
  p = must(buy(p, { symbol: 'A', qty: 2, price: 800, priceDay: '2026-12-17' }, ist('2026-12-18', '10:00'))).portfolio;
  p = must(buy(p, { symbol: 'A', qty: 3, price: 795, priceDay: '2026-12-18' }, ist('2026-12-18', '20:00'))).portfolio;
  const r = applyActions(p, div, at(795, '2026-12-18'));
  assert.equal(r.came[0].before, 12);
  assert.equal(r.portfolio.cash, Math.round((p.cash + 60) * 100) / 100);
  assert.equal(dividendsOf(r.portfolio), 60);
  assert.equal(applyActions(must(buy(newPortfolio(T0), { symbol: 'A', qty: 3, price: 795, priceDay: '2026-12-18' }, ist('2026-12-18', '20:00'))).portfolio, div, at(795, '2026-12-21')).came.length, 0);
});

test('trades saved before the price day was kept: a morning order used the last close', () => {
  const buyAt = (hour: string) => must(buy(newPortfolio(T0), { symbol: 'A', qty: 1, price: 100 }, ist('2026-12-18', hour))).portfolio;
  const bonus = { A: [act('2026-12-18', { shares: 2 })] };
  assert.equal(applyActions(buyAt('10:00'), bonus, at(50, '2026-12-18')).came.length, 1);
  assert.equal(applyActions(buyAt('16:00'), bonus, at(50, '2026-12-18')).came.length, 0);
});

test('no safety sale while the ex-dates are unknown, or after a business is split off', () => {
  const p = tenAt800();
  for (const [r, off] of [[applyActions(p, null, at(400, '2026-12-18')), 0], [applyActions(p, { A: [act('2026-12-18', { other: 'restructuring' })] }, at(400, '2026-12-18')), 1]] as const) {
    assert.ok(r.unsure.has('A'));
    assert.equal(r.splitOff.length, off);
    assert.equal(applyStops(r.portfolio, { A: 400 }, later(20), r.unsure).hit.length, 0);
  }
  const rights = applyActions(p, { A: [act('2026-12-18', { other: 'rights' })] }, at(700, '2026-12-18'));
  assert.equal(applyStops(rights.portfolio, { A: 700 }, later(20), rights.unsure).hit.length, 1);
});

test('the value by day has no cliff at a bonus, and counts the dividend', () => {
  const p = tenAt800(ist('2026-12-14', '16:00'));
  const r = applyActions(p, { A: [act('2026-12-16', { dividend: 5 }), act('2026-12-18', { shares: 2 })] }, at(410, '2026-12-18'));
  const closes = { A: [bar('2026-12-14', 400), bar('2026-12-15', 400), bar('2026-12-16', 397.5), bar('2026-12-17', 405), bar('2026-12-18', 410)] }; // as adjusted today
  const h = valueHistory(r.portfolio, closes, null, ist('2026-12-18', '20:00')).map(d => d.value);
  const c = p.cash;
  assert.deepEqual(h, [100_000, c + 8000, c + 8000, c + 8150, c + 8250].map(x => Math.round(x * 100) / 100));
  assert.equal(h.at(-1), valuation(r.portfolio, { A: 410 }).total);
});

test('the day of an API timestamp is the day in India', () => {
  assert.equal(dayOf('2026-12-18T10:00:00+00:00'), '2026-12-18');
  assert.equal(dayOf('2026-12-18T20:24:11'), '2026-12-19'); // no zone: UTC
  assert.equal(dayOf(null), null);
});

// ── old prices on purpose (lib/pricesAsOf.ts) ───────────────────────────────

const OLD = { priceDay: '2026-11-23', sharesDay: '2026-12-24' };
const lateOrder = (qty = 10, price = 800, now = ist('2026-12-25', '11:00')) => must(buy(newPortfolio(now), { symbol: 'A', name: 'A Ltd', qty, price, stopPct: 8, ...OLD }, now)).portfolio;

test('an order at an old price keeps which day it was, and other orders are saved as before', () => {
  assert.deepEqual([lateOrder().trades[0].priceDay, lateOrder().trades[0].sharesDay], ['2026-11-23', '2026-12-24']);
  const now = ist('2026-12-25', '12:00');
  const sold = must(sell(lateOrder(), 'A', 4, 810, now, 'order', OLD)).trade;
  assert.deepEqual([sold.priceDay, sold.sharesDay], ['2026-11-23', '2026-12-24']);
  assert.ok(!('priceDay' in must(sell(lateOrder(), 'A', 4, 810, now)).trade));
  assert.ok(!('sharesDay' in tenAt800().trades[0]));
  assert.deepEqual(applyStops(lateOrder(), { A: 700 }, now, new Set(), { A: OLD }).hit.map(t => [t.reason, t.priceDay]), [['stop', '2026-11-23']]);
});

test('with old prices a bonus comes when the prices allow for it, not 30 days later', () => {
  const p = lateOrder();
  assert.equal(applyActions(p, { A: [act('2026-12-28', { shares: 2 })] }, at(800, '2026-12-24')).came.length, 0);
  const r = applyActions(p, { A: [act('2026-12-28', { shares: 2 })] }, at(400, '2026-12-28')); // the price of 27 November, in shares of 28 December
  assert.deepEqual([r.portfolio.positions[0].qty, r.portfolio.positions[0].avgCost], [20, 400]);
  assert.equal(applyStops(r.portfolio, { A: 400 }, ist('2026-12-29', '10:00')).hit.length, 0);
  // Bought after it, at a price from before it that already allows for it: nothing more is due on those.
  const more = must(buy(r.portfolio, { symbol: 'A', qty: 5, price: 400, priceDay: '2026-11-27', sharesDay: '2026-12-28' }, ist('2026-12-29', '10:00'))).portfolio;
  assert.equal(applyActions({ ...more, applied: [] }, { A: [act('2026-12-28', { shares: 2 })] }, at(400, '2026-12-29')).came[0].before, 20);
});

test('a price from before the purchase is known to be one', () => {
  const live = tenAt800(); // bought at the price of 14 December
  assert.equal(boughtAfter(live, 'A', '2026-11-23'), true);
  assert.equal(boughtAfter(live, 'A', '2026-12-14'), false);
  assert.equal(boughtAfter(lateOrder(), 'A', '2026-11-23'), false);
  assert.equal(boughtAfter(live, 'B', '2026-11-23'), false);
});

test('orders at old prices are compared with NIFTY 50 from the day of the price', () => {
  const live = tenAt800();
  assert.equal(inPriceTime(live), live);
  const p = inPriceTime(lateOrder());
  assert.equal(p.startedAt, '2026-11-23T10:00:00.000Z');
  const close = (day: string, c: number) => ({ t: Date.parse(`${day}T03:45:00Z`) / 1000, close: c });
  const nifty = [close('2026-11-20', 100), close('2026-11-23', 200)];
  assert.equal(benchmarkSince(nifty, p.startedAt), null); // no older price has been shown since
  assert.equal(benchmarkSince([...nifty, close('2026-11-25', 210)], p.startedAt)!.toFixed(1), '5.0');
  assert.equal(valueHistory(p, { A: [close('2026-11-23', 800), close('2026-11-25', 880)] }, [...nifty, close('2026-11-25', 210)], ist('2026-12-27', '10:00')).length, 2);
  // One made at that day's own price first: the later order can't come before it.
  const both = inPriceTime(must(buy(live, { symbol: 'B', qty: 1, price: 10, ...OLD }, ist('2026-12-25', '11:00'))).portfolio);
  assert.equal(both.trades[1].at, live.trades[0].at);
  assert.equal(both.startedAt, live.startedAt);
});

test('looking back at an order at an old price starts on the day of the price', () => {
  const close = (day: string, c: number) => ({ t: Date.parse(`${day}T03:45:00Z`) / 1000, close: c });
  const nifty = [close('2026-11-20', 100), close('2026-11-23', 200), close('2026-12-07', 220)];
  const s = spellOf(lateOrder(), 'A', { price: 880, day: '2026-12-07' }, nifty)!;
  assert.deepEqual([s.from, s.to, s.gainPct.toFixed(1), (s.marketPct as number).toFixed(1)], ['2026-11-23', '2026-12-07', '10.0', '10.0']);
  const sold = must(sell(lateOrder(), 'A', 10, 880, ist('2027-01-08', '11:00'), 'order', { priceDay: '2026-12-07', sharesDay: '2027-01-07' }));
  assert.equal(spellOf(sold.portfolio, 'A', { sale: sold.trade.id }, nifty)!.to, '2026-12-07');
});
