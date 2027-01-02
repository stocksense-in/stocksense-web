// node --test lib/practiceEtf.test.ts
// An ETF bought and sold with practice money: its charges, its tax, and what Practice can't know about it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EtfQuote } from './etfHeld.ts';
import { etfAsQuote, gapInOrder } from './etfHeld.ts';
import { affordable, applyActions, applyStops, buy, charges, habits, missions, newPortfolio, sell, sttRate, type EtfTag, type Portfolio } from './paper.ts';
import { parse } from './paperBook.ts';
import { practiceHistory, practiceSale } from './tax.ts';

const D1 = '2026-09-01';
const T0 = new Date('2026-06-01T05:00:00Z'), T1 = new Date('2026-09-01T05:00:00Z');
const bought = (etf: EtfTag | undefined, symbol = 'X', qty = 100, on: Portfolio = newPortfolio(T0)) => {
  const r = buy(on, { symbol, qty, price: 100, stopPct: null, etf }, T0);
  assert.ok(r.ok);
  return r.portfolio;
};

test('STT: none on buying an ETF, a hundredth of a share’s on selling one of shares, none at all on the others', () => {
  const at = (side: 'BUY' | 'SELL', etf?: EtfTag) => Math.round(charges(side, 1_00_000, D1, etf).stt * 100) / 100;
  assert.deepEqual([at('BUY'), at('SELL')], [100, 100]);
  assert.deepEqual([at('BUY', 'equity'), at('SELL', 'equity'), at('SELL', 'unsure')], [0, 1, 1]);
  for (const k of ['listedDebt', 'listed'] as const) assert.deepEqual([at('BUY', k), at('SELL', k)], [0, 0]);
  // The rest is as on a share.
  for (const side of ['BUY', 'SELL'] as const) { const a = charges(side, 50_000, D1), b = charges(side, 50_000, D1, 'listed'); assert.deepEqual([b.stamp, b.exchange, b.sebi, b.gst], [a.stamp, a.exchange, a.sebi, a.gst]); }
  assert.equal(sttRate('BUY', D1), 0.001);
  assert.ok(affordable(10_005, 100, D1, 'equity') >= affordable(10_005, 100, D1));
});

test('an order keeps what kind it was, through saving, more buying and the sale', () => {
  const p = bought('listed', 'GOLDBEES'), more = bought(undefined, 'GOLDBEES', 50, p); // a page that doesn't know it is an ETF
  assert.deepEqual([more.positions[0].etf, more.trades[1].etf], ['listed', 'listed']);
  assert.deepEqual(parse(JSON.stringify(more)), more);
  const s = sell(more, 'GOLDBEES', 150, 110, T1);
  assert.ok(s.ok);
  assert.equal(s.trade.etf, 'listed');
  assert.ok(Math.abs(s.portfolio.cash - (1_00_000 - 15_000 - p.positions[0].buyCharges - charges('BUY', 5_000, D1, 'listed').total + 16_500 - charges('SELL', 16_500, D1, 'listed').total)) < 0.02);
});

test('tax on a practice sale goes by what it holds, and isn’t worked out where that is unsure', () => {
  const kind = (etf?: EtfTag) => practiceHistory(bought(etf))[0].kind;
  assert.deepEqual([kind(), kind('equity'), kind('listed'), kind('listedDebt'), kind('unsure')], ['equity', 'equity', 'listed', 'listedDebt', null]);
  const ask = (etf: EtfTag) => practiceSale(bought(etf), 'X', { qty: 100, price: 120, charges: charges('SELL', 12_000, D1, etf).total }, 30, '2026-09-01');
  const gold = ask('listed'), mixed = ask('unsure'), shares = ask('equity');
  assert.ok(gold.ok && shares.ok && !mixed.ok);
  assert.equal(mixed.why, 'kind');
  assert.ok(Math.abs(gold.sale.tax - gold.parts[0].gain * 0.312) < 1); // the income rate and the cess
  assert.ok(Math.abs(shares.sale.tax - shares.parts[0].gain * 0.208) < 1);
  // Every charge comes off the gain but STT, and a gold ETF pays none.
  assert.ok(Math.abs(gold.parts[0].gain - (2_000 - charges('BUY', 10_000, D1, 'listed').total - charges('SELL', 12_000, D1, 'listed').total)) < 0.02);
});

test('the habits are about companies: an ETF is no bet on one, and doesn’t count as a sector', () => {
  const p = bought('equity', 'NIFTYBEES', 500), m = Object.fromEntries(missions(p, { NIFTYBEES: 100 }, T0).map(x => [x.id, x]));
  assert.deepEqual([m.stops.done, m.diversify.progress, m.sizing.progress], [false, '0/3 sectors', 'No shares held']);
  assert.equal(habits(p, { NIFTYBEES: 100 }, T0, () => false).find(x => x.id === 'reasons')!.progress, '0/0 written');
});

test('when its units are split, nothing is sold on the fall, since only the day is known', () => {
  const r = buy(newPortfolio(T0), { symbol: 'X', qty: 10, price: 100, stopPct: 10, etf: 'equity' }, T0);
  assert.ok(r.ok);
  const split = [{ ex_date: '2026-08-01', shares: null, dividend: null, other: 'split', subject: 'Split of units' }], price = { X: { price: 10, day: '2026-08-03' } };
  const a = applyActions(r.portfolio, { X: split }, price);
  assert.deepEqual([a.portfolio, a.splitOff.length], [r.portfolio, 1]);
  assert.equal(applyStops(a.portfolio, { X: 10 }, T1, a.unsure).hit.length, 0);
  assert.equal(applyActions(r.portfolio, { X: [{ ...split[0], ex_date: '2026-05-01' }] }, price).splitOff.length, 0); // before it was bought
});

test('a wide gap is one line with what it comes to; a usual one says nothing', () => {
  const gap = (pct: number) => ({ pct, date: '2026-12-30', typical: 1 });
  assert.equal(gapInOrder(gap(0.4), 10_000, true), null);
  assert.equal(gapInOrder(null, 10_000, true), null);
  assert.match(gapInOrder(gap(37), 13_700, true)!, /37% above what it holds: about ₹3,700 of this order buys nothing but that gap/);
  assert.match(gapInOrder(gap(-6), 10_000, false)!, /6% below what it holds: selling now gives up/);
  const q = etfAsQuote({ symbol: 'SBIGOLD', name: 'SBI Gold ETF', price: 104.7, price_date: '2026-12-31' } as EtfQuote, 'SETFGOLD');
  assert.deepEqual([q.symbol, q.price, q.price_at], ['SETFGOLD', 104.7, '2026-12-31T10:00:00Z']); // priced under the symbol it is held by
});
