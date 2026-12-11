// node --test lib/paper.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  applyStops, benchmarkSince, buy, charges, missions, newPortfolio, parse, sell, stopPrice, valuation,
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
