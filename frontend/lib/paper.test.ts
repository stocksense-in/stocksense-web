// node --test lib/paper.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  affordable, applyStops, benchmarkSince, buy, charges, historyRange, missions, newPortfolio, parse, pricedTotal, sell,
  STARTERS, stopPrice, tradesCsv, valuation, valueHistory,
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
