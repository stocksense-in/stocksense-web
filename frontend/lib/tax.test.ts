import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyActions, bonusPart, buy, buyFund, CHARGES, newPortfolio, parse, sell, sellFund, type Portfolio } from './paper.ts';
import {
  deductible, fundKey, fundKind, heldNow, longFrom, partsOf, practiceHistory, practiceSale, saleTax, soldIn, take, termOf, yearOf, yearTax, type Gain, type Lot,
} from './tax.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';

const TODAY = '2026-12-22';

const short = (gain: number, kind: Gain['kind'] = 'equity'): Gain => ({ kind, term: 'short', gain });
const long = (gain: number, kind: Gain['kind'] = 'equity'): Gain => ({ kind, term: 'long', gain });
const at = (day: string) => new Date(`${day}T06:00:00Z`); // 11:30 in India
const own = (p: Portfolio, key: string) => practiceHistory(p).find(h => h.key === key)!;
function bought(p: Portfolio, qty: number, price: number, day: string): Portfolio {
  const r = buy(p, { symbol: 'INFY', name: 'Infosys', qty, price, priceDay: day }, at(day));
  assert.ok(r.ok); return r.portfolio;
}

test('the course’s example: ₹30,000 made in 8 months is ₹6,000 of tax plus cess, and none after 14 months', () => {
  assert.equal(yearTax([short(30_000)], 30, TODAY).tax, 6240);
  assert.equal(yearTax([long(30_000)], 30, TODAY).tax, 0);
});

test('long-term gains: 12.5% above ₹1.25 lakh in a year', () => {
  const y = yearTax([long(200_000)], 30, TODAY);
  assert.equal(y.tax, 9750); // 75,000 × 12.5% = 9,375, and 4% cess
  assert.deepEqual([y.exemptUsed, y.exemptLeft], [125_000, 0]);
  assert.equal(yearTax([long(125_000)], 30, TODAY).tax, 0);
});

test('gold and overseas funds: slab rate, then 12.5% with no exemption. Debt funds: slab rate', () => {
  assert.equal(yearTax([short(10_000, 'other')], 20, TODAY).tax, 2080);
  assert.equal(yearTax([long(10_000, 'other')], 20, TODAY).tax, 1300);
  assert.equal(yearTax([long(10_000, 'other')], 20, TODAY).exemptUsed, 0);
  assert.equal(yearTax([short(10_000, 'debt')], 0, TODAY).tax, 0);
});

test('a short-term loss is set against any gain, a long-term loss only against long-term gains', () => {
  assert.equal(yearTax([short(10_000), long(-10_000)], 30, TODAY).tax, 2080);
  assert.deepEqual(yearTax([short(10_000), long(-10_000)], 30, TODAY).carry, { short: 0, long: 10_000 });
  assert.equal(yearTax([short(-50_000), long(175_000)], 30, TODAY).tax, 0);
  assert.equal(yearTax([short(-4_000), short(10_000)], 30, TODAY).tax, 1248);
  assert.deepEqual(yearTax([short(-4_000)], 30, TODAY).carry, { short: 4_000, long: 0 });
});

test('a loss goes where it saves most', () => {
  // 30% slab gains before 20% share gains; at a 10% slab the other way round
  assert.equal(yearTax([short(-1_000), short(-1_000, 'debt'), short(5_000, 'debt'), long(2_000, 'other')], 30, TODAY).tax, r2(3_000 * 0.3 * 1.04 + 2_000 * 0.125 * 1.04));
  // Long-term: gold, which has no exemption, before shares
  assert.equal(yearTax([long(-3_000), long(3_000, 'other')], 30, TODAY).tax, 0);
});
const r2 = (x: number) => Math.round(x * 100) / 100;

test('long-term starts the day after 12 months, or 24 for gold and overseas funds, and never for new debt funds', () => {
  assert.equal(longFrom('2026-12-22', 'equity', TODAY), '2027-12-23');
  assert.equal(longFrom('2028-02-29', 'equity', TODAY), '2029-03-01');
  assert.equal(longFrom('2026-12-31', 'equity', TODAY), '2028-01-01');
  assert.equal(longFrom('2026-12-22', 'other', TODAY), '2028-12-23');
  assert.equal(longFrom('2026-12-22', 'debt', TODAY), null);
  assert.equal(longFrom('2023-03-31', 'debt', TODAY), '2025-04-01');
  assert.equal(termOf('2026-12-22', '2027-12-22', 'equity'), 'short');
  assert.equal(termOf('2026-12-22', '2027-12-23', 'equity'), 'long');
});

test('financial years run April to March', () => {
  assert.deepEqual(yearOf('2027-03-31'), { start: '2026-04-01', end: '2027-03-31', label: '2026-27' });
  assert.equal(yearOf('2027-04-01').label, '2027-28');
  assert.equal(yearOf('2099-05-01').label, '2099-00');
});

test('funds are taxed by what they hold, and it says so when that can’t be told', () => {
  assert.equal(fundKind('Flexi Cap', 'A Flexi Cap Fund'), 'equity');
  assert.equal(fundKind('Arbitrage'), 'equity');
  assert.equal(fundKind('Liquid'), 'debt');
  assert.equal(fundKind('Index Fund (Equity)', 'X Nifty 50 Index Fund'), 'equity');
  assert.equal(fundKind('Index Fund (Equity)', 'X NASDAQ 100 Index Fund'), 'other');
  assert.equal(fundKind('FoF Domestic', 'X Gold ETF FoF'), 'other');
  assert.equal(fundKind('FoF Domestic', 'X Nifty 50 ETF FoF'), null);
  assert.equal(fundKind('FoF Domestic', 'Mirae Asset MSCI India Capital Markets Select ETF FOF'), null); // Indian companies: not foreign for being MSCI's list
  assert.equal(fundKind('Index Fund (Hybrid)', 'DSP Nifty SDL Plus G-Sec Jun 2028 30:70 Index Fund'), 'debt'); // bonds and nothing else
  assert.equal(fundKind('Index Fund (Hybrid)', 'HDFC Nifty LargeMidcap250 Plus 8-13 yr G-sec 70:30 Index Fund'), null);
  assert.equal(fundKind('FoF Overseas'), 'other');
  assert.equal(fundKind('Balanced Advantage'), null);
  assert.equal(fundKind('Sectoral/Thematic', 'X US Technology Fund'), null);
  assert.equal(fundKind(null), null);
});

test('STT can’t be deducted, the other charges can', () => {
  assert.equal(rulesOn(TEXT_DAY).stt, CHARGES.stt);
  assert.equal(deductible(118.9, 100_000, TODAY), 18.9);
});

test('the oldest shares are sold first', () => {
  const lots: Lot[] = [{ day: '2026-01-01', qty: 10, cost: 100, fees: 0 }, { day: '2026-11-01', qty: 10, cost: 150, fees: 0 }];
  const { taken, left } = take(lots, 12);
  assert.deepEqual(taken.map(l => l.qty), [10, 2]);
  assert.deepEqual(left.map(l => [l.day, l.qty]), [['2026-11-01', 8]]);
  const parts = partsOf(taken, 200, 12, '2027-02-01', 'equity');
  assert.deepEqual(parts.map(x => [x.term, x.gain]), [['long', 990], ['short', 98]]);
});

test('a practice sale: tax by lot, and what waiting would change', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01');
  p = bought(p, 10, 1200, '2026-11-02');
  const h = own(p, 'INFY');
  assert.deepEqual(h.lots!.map(l => [l.day, l.qty, l.cost]), [['2026-10-01', 10, 1000], ['2026-11-02', 10, 1200]]);
  const parts = partsOf(take(h.lots!, 15).taken, 1500, 0, '2026-12-22', 'equity');
  const s = saleTax(parts, 22_000, [], 30, '2026-12-22');
  const gain = parts.reduce((n, x) => n + x.gain, 0);
  assert.equal(s.tax, r2(gain * 0.2 * 1.04));
  assert.equal(s.keep, r2(22_000 - s.tax));
  assert.deepEqual(s.waits.map(w => [w.from, w.qty]), [['2027-10-02', 10], ['2027-11-03', 15]]);
  assert.equal(s.waits[1].saving, s.tax, 'all of it, inside the exemption');
  assert.ok(Math.abs(s.waits[1].fall - s.tax / 22_500 * 100) < 1e-9);
});

test('a loss lowers the tax on the year’s other gains, and is never shown as money in hand', () => {
  const parts = partsOf([{ day: '2026-10-01', qty: 10, cost: 200, fees: 0 }], 100, 0, '2026-12-22', 'equity');
  const s = saleTax(parts, 1000, [short(5_000)], 30, '2026-12-22');
  assert.equal(s.tax, -208);
  assert.equal(s.keep, 1000);
  assert.deepEqual(s.waits, []);
});

test('waiting in the same year keeps the year’s other gains; in the next it starts afresh', () => {
  const lot = (day: string) => partsOf([{ day, qty: 1, cost: 0, fees: 0 }], 10_000, 0, '2026-12-22', 'equity');
  assert.equal(saleTax(lot('2026-01-10'), 10_000, [long(125_000)], 30, '2026-12-22').waits[0].saving, 780); // 2,080 now, 1,300 then
  assert.equal(saleTax(lot('2026-05-10'), 10_000, [long(125_000)], 30, '2026-12-22').waits[0].saving, 2080);
});

const act = (p: Portfolio, shares: number | null, subject: string, exDate = '2026-11-20', day = '2026-11-20') =>
  applyActions(p, { INFY: [{ ex_date: exDate, shares, dividend: null, other: null, subject }] }, { INFY: { price: 500, day } }).portfolio;

test('a bonus: free shares with their own clock. A split: the same purchase in more pieces', () => {
  const start = bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01');
  assert.deepEqual(own(act(start, 2, 'Bonus 1:1'), 'INFY').lots!.map(l => [l.day, l.qty, l.cost, !!l.free]),
    [['2026-10-01', 10, 1000, false], ['2026-11-20', 10, 0, true]]);
  assert.deepEqual(own(act(start, 5, 'Face Value Split From Rs 10/- To Rs 2/-'), 'INFY').lots!.map(l => [l.day, l.qty, l.cost]), [['2026-10-01', 50, 200]]);
  // Both on one day: 10 become 50 by the split, and 50 more come free
  assert.deepEqual(own(act(start, 10, 'Bonus 1:1; Face Value Split From Rs 10/- To Rs 2/-'), 'INFY').lots!.map(l => [l.qty, l.cost]), [[50, 200], [50, 0]]);
});

test('shares bought on the ex-date don’t get the bonus, and a part share is left out', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 5, 1000, '2026-10-01');
  p = bought(p, 4, 500, '2026-11-20');
  p = act(p, 1.5, 'Bonus 1:2', '2026-11-20', '2026-11-23');
  assert.equal(p.positions[0].qty, 11);
  assert.deepEqual(own(p, 'INFY').lots!.map(l => [l.qty, l.cost]), [[5, 1000], [2, 0], [4, 500]]);
});

test('shares sold after the ex-date but before it was applied', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01');
  const s = sell(p, 'INFY', 4, 500, new Date('2026-11-20T11:00:00Z'));
  assert.ok(s.ok); p = act(s.portfolio, 2, 'Bonus 1:1');
  assert.equal(p.positions[0].qty, 12);
  assert.deepEqual(own(p, 'INFY').lots!.map(l => [l.qty, l.cost]), [[6, 1000], [6, 0]]);
});

test('portfolios saved before the kind of action was kept: can’t be worked out, until the ex-dates load again', () => {
  const start = act(bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01'), 2, 'Bonus 1:1');
  const old = parse(JSON.stringify({ ...start, applied: start.applied!.map(a => ({ ...a, bonus: undefined })) }))!;
  assert.equal(own(old, 'INFY').lots, null);
  const again = act(old, 2, 'Bonus 1:1');
  assert.equal(own(again, 'INFY').lots!.length, 2);
  assert.equal(again.cash, old.cash);
  assert.deepEqual(again.positions, old.positions);
  assert.equal(act(again, 2, 'Bonus 1:1'), again, 'nothing left to fill in');
  assert.equal(bonusPart({ shares: 10, subject: 'Bonus and split' }), undefined);
});

test('trades missing from the log: said, not guessed', () => {
  const full = bought(bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01'), 5, 1100, '2026-10-05');
  const cut = { ...full, trades: full.trades.slice(1) };
  assert.equal(own(cut, 'INFY').lots, null);
  assert.equal(soldIn(cut, practiceHistory(cut), yearOf('2026-12-22')).cut, true);
  assert.equal(soldIn(full, practiceHistory(full), yearOf('2026-12-22')).cut, false);
});

test('fund units: oldest first, stamp duty counts, and the kind outlives the holding', () => {
  let p = newPortfolio(at('2026-10-01'));
  const put = (amount: number, nav: number, day: string) => {
    const r = buyFund(p, { code: 7, name: 'X Liquid Fund', category: 'Liquid', amount, nav, navDate: day }, at(day)); assert.ok(r.ok); p = r.portfolio;
  };
  put(1000, 10, '2026-10-01'); put(1000, 20, '2026-11-02');
  const s = sellFund(p, 7, p.funds![0].units, at('2026-12-01')); assert.ok(s.ok); p = s.portfolio;
  const h = own(p, fundKey(7));
  assert.deepEqual([h.kind, h.lots], ['debt', []]);
  const { sales } = soldIn(p, practiceHistory(p), yearOf('2026-12-22'));
  assert.equal(sales[0].parts.length, 2);
  assert.ok(Math.abs(sales[0].parts.reduce((n, x) => n + x.gain, 0) - s.trade.pnl!) < 0.03, 'the same as the sale showed');
});

test('a sale’s gains by lot are its profit with STT added back', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01');
  const s = sell(p, 'INFY', 10, 1100, at('2026-12-01')); assert.ok(s.ok); p = s.portfolio;
  const [sale] = soldIn(p, practiceHistory(p), yearOf('2026-12-22')).sales;
  assert.equal(sale.parts[0].gain, r2(s.trade.pnl! + 10 + 11));
});

test('a sale after another this year pays only for what it adds, and says when something couldn’t be counted', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 20, 1000, '2026-10-01');
  const s = sell(p, 'INFY', 10, 900, at('2026-11-02')); assert.ok(s.ok); p = s.portfolio;
  const bill = practiceSale(p, 'INFY', { qty: 10, price: 1200, charges: 0, got: 12_000 }, 30, '2026-12-22');
  assert.ok(bill.ok);
  assert.ok(bill.counted && !bill.partial);
  const gain = bill.parts[0].gain + soldIn(p, practiceHistory(p), yearOf('2026-12-22')).sales[0].parts[0].gain;
  assert.equal(bill.sale.tax, r2(gain * 0.208), 'the earlier loss is set against this gain');
  assert.deepEqual(practiceSale(p, 'TCS', { qty: 1, price: 1, charges: 0, got: 1 }, 30, '2026-12-22'), { ok: false, why: 'history' });
});

test('what is held today, by purchase, and what is left out', () => {
  let p = bought(newPortfolio(at('2026-10-01')), 10, 1000, '2026-10-01');
  const r = buyFund(p, { code: 9, name: 'X Balanced Advantage Fund', category: 'Balanced Advantage', amount: 1000, nav: 10, navDate: '2026-10-01' }, at('2026-10-01'));
  assert.ok(r.ok); p = r.portfolio;
  const now = heldNow(practiceHistory(p), k => (k === 'INFY' ? 1100 : 10), '2026-12-22');
  assert.deepEqual(now.holdings.map(h => [h.name, h.parts.length]), [['Infosys', 1]]);
  assert.deepEqual(now.unknown, [{ name: 'X Balanced Advantage Fund', why: 'kind' }]);
  assert.equal(heldNow(practiceHistory(p), () => null, '2026-12-22').unknown[0].why, 'price');
});
