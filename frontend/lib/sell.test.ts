import assert from 'node:assert/strict';
import { test } from 'node:test';
import { charges } from './paperBook.ts';
import {
  acrossYears, bill, billEitherWay, buysProblem, buysProblemAt, companyFacts, earlierOf, emptySaved, fromHash, fundMoves, fundMovesText, goalLine, lastDay, LOOK, lookFor, moneyDays, moveSince, movesText, newMoneyForPart, openDays, parseSaved, partOfAll, placeMoney, qtyForCash, qtyForPart,
  resultsText, sellHref, sipBuys, STEPS, tradedText, unlocked, WHYS, type Ask, type Bill, type Buy, type Saved,
} from './sell.ts';
import { rulesOn } from './rules.ts';
import { take, type Gain } from './tax.ts';

const RULES = rulesOn('2026-12-22');

const none = () => 0, real = (v: number) => charges('SELL', v).total;
const S = (gain: number): Gain => ({ kind: 'equity', term: 'short', gain }), L = (gain: number): Gain => ({ kind: 'equity', term: 'long', gain });
const buy = (qty: number, price: number, day: string): Buy => ({ qty, price, day });
const ask = (o: Partial<Ask> & Pick<Ask, 'buys' | 'qty' | 'price'>): Ask => ({ kind: 'equity', today: '2027-01-05', slab: 30, earlier: [], charges: none, load: null, ...o });
const close = (a: number, b: number, e = 0.011, m = '') => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} is not ${b}`);

// Worked out by hand. 20% and 4% cess are 20.8% of a short-term gain; 12.5% and cess are 13% of a long-term one above ₹1,25,000.
const BY_HAND: [string, Partial<Ask> & Pick<Ask, 'buys' | 'qty' | 'price'>, Partial<Omit<Bill, 'parts' | 'sale' | 'exempt'>> & { adds?: number; used?: number; free?: number }][] = [
  ['7 months: 5,000 × 20.8%', { buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150 }, { gain: 5000, tax: 1040, keep: 13_960 }],
  ['19 months: inside the free part', { buys: [buy(100, 100, '2025-06-01')], qty: 100, price: 150 }, { tax: 0, keep: 15_000, used: 5000, free: 120_000 }],
  ['12 months to the day is still short-term', { buys: [buy(100, 100, '2026-01-05')], qty: 100, price: 150 }, { tax: 1040 }],
  ['a day more is long-term', { buys: [buy(100, 100, '2026-01-04')], qty: 100, price: 150 }, { tax: 0 }],
  ['2,00,000 long-term: 75,000 × 13%', { buys: [buy(1000, 300, '2024-01-10')], qty: 1000, price: 500 }, { tax: 9750, keep: 490_250, used: 125_000, free: 0 }],
  ['exactly 1,25,000 long-term is free', { buys: [buy(1000, 375, '2024-01-10')], qty: 1000, price: 500 }, { tax: 0, used: 125_000 }],
  ['1,000 above it: 130', { buys: [buy(1000, 374, '2024-01-10')], qty: 1000, price: 500 }, { tax: 130 }],
  ['1,00,000 of the free part used before: 25,000 × 13%', { buys: [buy(500, 400, '2024-01-10')], qty: 500, price: 500, earlier: [L(100_000)] }, { tax: 3250, used: 25_000, free: 0 }],
  ['all of it used before: 5,000 × 13%', { buys: [buy(100, 100, '2025-06-01')], qty: 100, price: 150, earlier: [L(300_000)] }, { tax: 650, used: 0 }],
  ['a larger short-term loss before covers it', { buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150, earlier: [S(-20_000)] }, { tax: 0, offset: 1040 }],
  ['a smaller one covers a part: 2,000 × 20.8%', { buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150, earlier: [S(-3000)] }, { tax: 416, offset: 624 }],
  ['a long-term loss can’t cover a short-term gain', { buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150, earlier: [L(-50_000)] }, { tax: 1040, offset: 0 }],
  ['but it covers a long-term one: (2,00,000 − 50,000 − 1,25,000) × 13%', { buys: [buy(1000, 300, '2024-01-10')], qty: 1000, price: 500, earlier: [L(-50_000)] }, { tax: 3250, offset: 6500 }],
  ['oldest first: 50 long-term and free, 10 short-term with 100 made', { buys: [buy(50, 100, '2024-01-10'), buy(50, 140, '2026-10-01')], qty: 60, price: 150 }, { gain: 2600, tax: 20.8, used: 2500 }],
  ['the same, typed newest first', { buys: [buy(50, 140, '2026-10-01'), buy(50, 100, '2024-01-10')], qty: 60, price: 150 }, { gain: 2600, tax: 20.8, used: 2500 }],
  ['only the old half: nothing to pay', { buys: [buy(50, 100, '2024-01-10'), buy(50, 140, '2026-10-01')], qty: 50, price: 150 }, { gain: 2500, tax: 0 }],
  ['a loss adds no tax and is left over', { buys: [buy(100, 200, '2026-06-01')], qty: 100, price: 150 }, { gain: -5000, tax: 0, keep: 15_000, carry: 5000 }],
  ['a short-term loss lowers the tax on gains made before', { buys: [buy(100, 200, '2026-06-01')], qty: 100, price: 150, earlier: [S(20_000)] }, { tax: 0, adds: -1040, keep: 15_000, carry: 0 }],
  ['a long-term loss doesn’t, when those were short-term', { buys: [buy(100, 200, '2024-06-01')], qty: 100, price: 150, earlier: [S(20_000)] }, { tax: 0, adds: 0, carry: 5000 }],
  ['a long-term loss beside a short-term gain in one sale: 2,500 × 20.8%', { buys: [buy(50, 200, '2024-01-10'), buy(50, 100, '2026-06-01')], qty: 100, price: 150 }, { gain: 0, tax: 520, carry: 2500 }],
  ['a short-term loss beside a long-term gain: they cancel', { buys: [buy(50, 100, '2024-01-10'), buy(50, 200, '2026-06-01')], qty: 100, price: 150 }, { gain: 0, tax: 0, used: 0, carry: 0 }],
  ['a bond fund at 30%: 2,000 × 31.2%', { kind: 'debt', buys: [buy(1000, 10, '2024-01-10')], qty: 1000, price: 12 }, { tax: 624 }],
  ['a bond fund at 5%: 2,000 × 5.2%', { kind: 'debt', slab: 5, buys: [buy(1000, 10, '2024-01-10')], qty: 1000, price: 12 }, { tax: 104 }],
  ['a bond fund for someone who pays no tax', { kind: 'debt', slab: 0, buys: [buy(1000, 10, '2024-01-10')], qty: 1000, price: 12 }, { tax: 0 }],
  ['a bond fund bought the day before the rule changed: 2,000 × 13%', { kind: 'debt', buys: [buy(1000, 10, '2023-03-31')], qty: 1000, price: 12 }, { tax: 260, used: 0 }],
  ['the same, sold within 24 months: 2,000 × 31.2%', { kind: 'debt', today: '2024-12-31', buys: [buy(1000, 10, '2023-03-31')], qty: 1000, price: 12 }, { tax: 624 }],
  ['a bond ETF of that day, which is listed and needs 12: 2,000 × 13%', { kind: 'listedDebt', etf: 'listedDebt', today: '2024-12-31', buys: [buy(1000, 10, '2023-03-31')], qty: 1000, price: 12 }, { tax: 260, used: 0 }],
  ['gold, 25 months: 2,000 × 13%, with no free part', { kind: 'other', buys: [buy(1000, 10, '2024-12-01')], qty: 1000, price: 12 }, { tax: 260, used: 0 }],
  ['gold, 14 months, at 20%: 2,000 × 20.8%', { kind: 'other', slab: 20, buys: [buy(1000, 10, '2025-11-01')], qty: 1000, price: 12 }, { tax: 416 }],
  ['an exit load of 1% of 12,000, which also lowers the gain: 1,880 × 20.8%', { buys: [buy(1000, 10, '2026-06-01')], qty: 1000, price: 12, load: { pct: 1, days: 365 } }, { load: 120, loaded: 1000, got: 11_880, gain: 1880, tax: 391.04, keep: 11_488.96 }],
  ['a load only on the 300 newer units', { buys: [buy(500, 10, '2025-06-01'), buy(500, 11, '2026-06-01')], qty: 800, price: 12, load: { pct: 1, days: 365 } }, { load: 36, loaded: 300, got: 9564, gain: 1264, tax: 54.91 }],
  ['365 days held: no load', { buys: [buy(1000, 10, '2026-01-05')], qty: 1000, price: 12, load: { pct: 1, days: 365 } }, { load: 0, loaded: 0, tax: 416 }],
  ['bonus shares cost nothing: 7,500 × 20.8%', { buys: [buy(50, 100, '2024-01-10'), buy(50, 0, '2026-06-01')], qty: 100, price: 150 }, { gain: 10_000, tax: 1560, used: 2500 }],
  // STT 15, exchange 0.4455, SEBI 0.015, GST 0.08289, depository 15.93: 31.47 in all, of which 16.47 lowers the gain
  ['a share with its charges: 4,983.53 × 20.8%', { buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150, charges: real }, { charges: 31.47, got: 14_968.53, gain: 4983.53, tax: 1036.57, keep: 13_931.96 }],
  ['a share fund’s STT of ₹1 on a lakh, which doesn’t lower the gain', { buys: [buy(1000, 10, '2026-06-01')], qty: 1000, price: 12, charges: v => v * RULES.sttFund }, { charges: 0.12, got: 11_999.88, gain: 2000, tax: 416 }],
];

test(`${BY_HAND.length} sales worked out by hand`, () => {
  assert.ok(BY_HAND.length >= 25);
  for (const [what, a, want] of BY_HAND) {
    const b = bill(ask(a))!;
    const { adds, used, free, ...rest } = want;
    for (const [k, v] of Object.entries(rest)) close(b[k as 'tax'], v as number, 0.006, `${what}, ${k}`);
    if (adds !== undefined) close(b.sale.tax, adds, 0.006, `${what}, adds`);
    if (used !== undefined) close(b.exempt.used, used, 0.006, `${what}, free part used`);
    if (free !== undefined) close(b.exempt.left, free, 0.006, `${what}, free part left`);
  }
});

test('no bill for more than is owned, for nothing, or without a day', () => {
  const buys = [buy(10, 100, '2026-06-01')];
  assert.equal(bill(ask({ buys, qty: 11, price: 100 })), null);
  assert.equal(bill(ask({ buys, qty: 0, price: 100 })), null);
  assert.equal(bill(ask({ buys: [{ ...buys[0], day: null }], qty: 1, price: 100 })), null);
});

test('with no day, both answers are given and the true one is always one of them', () => {
  const e = billEitherWay(ask({ buys: [{ day: null, qty: 1000, price: 300 }], qty: 1000, price: 500 }))!;
  assert.deepEqual([e.long.tax, e.short.tax], [9750, 41_600]);
  assert.equal(billEitherWay(ask({ kind: 'debt', buys: [{ day: null, qty: 1000, price: 10 }], qty: 1000, price: 12 }))!.long.tax, 260);
});

// ── nothing counted twice ──

/** The same numbers every run. */
function dice(seed: number) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
const KINDS = ['equity', 'debt', 'other'] as const;
function someone(r: () => number) {
  const fund = r() < 0.5, kind = fund ? KINDS[Math.floor(r() * 3)] : 'equity' as const;
  const buys = Array.from({ length: 1 + Math.floor(r() * 9) }, () => buy(fund ? Math.round(r() * 2e6 + 1) / 1000 : 1 + Math.floor(r() * 900), Math.round(r() * 90_000 + 100) / 100,
    new Date(Date.UTC(2022, 0, 1) + Math.floor(r() * 1830) * 86_400_000).toISOString().slice(0, 10)));
  const all = buys.reduce((s, b) => s + b.qty, 0), step = fund ? 0.001 : 1, qty = Math.max(step, Math.floor(all * r() / step) * step);
  const earlier = r() < 0.5 ? earlierOf({ short: Math.round(r() * 4e5 - 2e5), long: Math.round(r() * 6e5 - 2e5) }) : [];
  return { fund, step, all, a: ask({ kind, buys, qty: Math.round(qty * 1000) / 1000, price: Math.round(r() * 120_000 + 100) / 100, slab: [0, 5, 20, 30][Math.floor(r() * 4)], earlier,
    charges: fund ? none : real, load: fund && r() < 0.5 ? { pct: 1, days: 365 } : null }) };
}

test('in 3,000 sales every share, rupee of cost, charge and load is counted once', () => {
  const r = dice(7);
  for (let i = 0; i < 3000; i++) {
    const { a, all } = someone(r), b = bill(a)!, sum = (f: (p: Bill['parts'][0]) => number) => b.parts.reduce((s, p) => s + f(p), 0), n = b.parts.length;
    close(sum(p => p.qty), a.qty, 1e-5, 'shares');
    close(sum(p => p.value), b.value, 0.01 * (n + 1), 'value');
    const stt = a.charges === none ? 0 : Math.round(b.value * RULES.stt * 100) / 100;
    close(sum(p => p.fees), Math.max(0, b.charges - stt) + b.load, 0.01 * n, 'charges and load');
    const sold = take([...a.buys].sort((x, y) => x.day!.localeCompare(y.day!)).map(x => ({ day: x.day!, qty: x.qty, cost: x.price, fees: 0 })), a.qty);
    close(sum(p => p.cost), sold.taken.reduce((s, l) => s + l.qty * l.cost, 0), 0.01 * n, 'cost');
    close(sold.left.reduce((s, l) => s + l.qty, 0) + a.qty, all, 1e-4, 'what is left');
    close(b.got + b.charges + b.load, b.value, 0.006, 'paid out');
    close(b.keep + b.tax, b.got, 0.006, 'kept');
    assert.ok(b.exempt.used >= 0 && b.exempt.used + b.exempt.left <= RULES.exempt + 0.01, 'the free part is given once');
    assert.ok(b.loaded <= a.qty + 1e-6 && b.carry >= 0 && b.offset >= 0);
  }
});

test('selling in two goes on one day brings the same tax as selling at once', () => {
  const r = dice(11);
  for (let i = 0; i < 2000; i++) {
    const { a, step } = someone(r);
    const one = { ...a, charges: none }, first = Math.round(Math.floor(a.qty * r() / step) * step * 1000) / 1000;
    if (first <= 0 || first >= a.qty) continue;
    const whole = bill(one)!, x = bill({ ...one, qty: first })!;
    const left = take([...a.buys].sort((p, q) => p.day!.localeCompare(q.day!)).map(b => ({ day: b.day!, qty: b.qty, cost: b.price, fees: 0 })), first).left.map(l => buy(l.qty, l.cost, l.day));
    const y = bill({ ...one, buys: left, qty: Math.round((a.qty - first) * 1000) / 1000, earlier: [...a.earlier, ...x.parts] })!;
    close(x.sale.tax + y.sale.tax, whole.sale.tax, 0.3, `case ${i}`);
    close(x.load + y.load, whole.load, 0.05);
  }
});

test('in two tax years nothing is sold twice, and waiting is only mentioned when it changes something', () => {
  const r = dice(13);
  let some = 0;
  for (let i = 0; i < 600; i++) {
    const { a, step } = someone(r), t = acrossYears(a, step);
    if (!t) continue;
    some++;
    close(t.now + t.later, a.qty, 1e-5);
    assert.ok(t.now >= 0 && t.later > 0 && t.saving >= 100 && t.saving <= bill(a)!.tax + 0.5 && t.from === '2027-04-01', JSON.stringify(t));
  }
  assert.ok(some > 30);
});

test('two tax years by hand', () => {
  // 2,00,000 made: 625 shares use up this year's 1,25,000, and the other 75,000 is free next year
  const t = acrossYears(ask({ buys: [buy(1000, 300, '2024-01-10')], qty: 1000, price: 500 }), 1)!;
  assert.deepEqual([t.now, t.later, t.from, t.saving], [625, 375, '2027-04-01', 9750]);
  close(t.fall, 9750 / 187_500 * 100);
  // bought last March: long-term by 1 April
  assert.deepEqual(acrossYears(ask({ buys: [buy(100, 100, '2026-03-20')], qty: 100, price: 150 }), 1)?.saving, 1040);
  assert.equal(acrossYears(ask({ buys: [buy(100, 100, '2025-03-20')], qty: 100, price: 150 }), 1), null);
  // under ₹100 isn't worth a mention, and a second day of selling pays its charges again
  assert.equal(acrossYears(ask({ buys: [buy(10, 105, '2026-03-20')], qty: 10, price: 150 }), 1), null);
  const paid = acrossYears(ask({ buys: [buy(1000, 300, '2024-01-10')], qty: 1000, price: 500, charges: real }), 1)!;
  assert.ok(paid.saving < 9750 - 15 && paid.saving > 9750 - 90, String(paid.saving));
});

test('the least to sell for an amount in hand', () => {
  const a = ask({ buys: [buy(100, 100, '2026-06-01')], qty: 100, price: 150 }), keep = (qty: number) => bill({ ...a, qty })!.keep;
  assert.equal(qtyForCash(5000, 100, 1, keep), 36); // 139.60 kept of each
  assert.ok(keep(36) >= 5000 && keep(35) < 5000);
  assert.equal(qtyForCash(13_960, 100, 1, keep), 100);
  assert.equal(qtyForCash(13_961, 100, 1, keep), null);
  const u = qtyForCash(5000, 100, 0.001, keep)!;
  assert.ok(u > 35 && u < 36 && keep(u) >= 5000);
});

test('purchases that can’t be right are refused, and a lone one may have no day', () => {
  const t = '2027-01-05';
  assert.equal(buysProblem([{ day: null, qty: 1, price: 1 }], 'stock', t), null);
  assert.match(buysProblem([{ day: null, qty: 1, price: 1 }, buy(1, 1, '2026-01-01')], 'stock', t)!, /oldest/);
  assert.match(buysProblem([buy(1.5, 1, '2026-01-01')], 'stock', t)!, /whole/);
  assert.equal(buysProblem([buy(1.5, 1, '2026-01-01')], 'fund', t), null);
  assert.match(buysProblem([buy(1, 1, '2027-01-06')], 'stock', t)!, /later than today/);
  assert.match(buysProblem([buy(1, 1, '2026-02-30')], 'stock', t)!, /real day/);
  assert.match(buysProblem([buy(1, NaN, '2026-02-03')], 'stock', t)!, /paid/);
  assert.equal(buysProblem([buy(1, 0, '2026-02-03')], 'stock', t), null); // bonus shares
  assert.match(buysProblem([], 'stock', t)!, /one purchase/);
  // and it says which field, so that the page can go there
  const at = (b: Parameters<typeof buysProblemAt>[0]) => { const p = buysProblemAt(b, 'stock', t); return p && [p.i, p.field]; };
  assert.deepEqual(at([buy(1, 1, '2026-01-01'), buy(1, NaN, '2026-02-03')]), [1, 'price']);
  assert.deepEqual(at([buy(1, 1, '2026-01-01'), { day: null, qty: 1, price: 1 }]), [1, 'day']);
  assert.equal(at([buy(1, 1, '2026-01-01')]), null);
});

test('a monthly SIP becomes its own purchases, at the fund’s values of those days', () => {
  const navs = [['2026-01-02', 10], ['2026-01-30', 11], ['2026-02-06', 12], ['2026-03-06', 12.5]].map(([date, nav]) => ({ date: date as string, nav: nav as number }));
  const b = sipBuys(navs, { from: '2026-01-31', to: '2026-03-31', amount: 1200 });
  assert.deepEqual(b, [buy(99.995, 12, '2026-02-06'), buy(95.995, 12.5, '2026-03-06')]); // the first two months' days both fall before 6 March's value
  assert.deepEqual(sipBuys(navs, { from: '2026-01-02', to: '2026-02-28', amount: 1000 })[0], buy(99.995, 10, '2026-01-02'));
});

// ── days ──

const SHUT = new Set(['2027-01-26']), open = openDays(d => SHUT.has(d));

test('weekends and holidays aren’t working days', () => assert.deepEqual(['2027-01-22', '2027-01-23', '2027-01-24', '2027-01-25', '2027-01-26'].map(open), [true, false, false, true, false]));

test('when the money arrives', () => {
  assert.deepEqual(moneyDays('2027-01-04', 'stock', open), { sold: '2027-01-04', broker: '2027-01-05', bank: '2027-01-06' });
  assert.deepEqual(moneyDays('2027-01-07', 'stock', open), { sold: '2027-01-07', broker: '2027-01-08', bank: '2027-01-11' });
  assert.deepEqual(moneyDays('2027-01-23', 'stock', open), { sold: '2027-01-25', broker: '2027-01-27', bank: '2027-01-28' });
  assert.deepEqual(moneyDays('2027-01-04', 'fund', open), { sold: '2027-01-04', broker: null, bank: '2027-01-07' });
  assert.equal(moneyDays('2027-01-04', 'fund', open, true).bank, '2027-01-11');
});

test('the last day to sell, for money needed by a day', () => {
  assert.equal(lastDay('2027-01-28', '2027-01-05', 'stock', open), '2027-01-25');
  assert.equal(lastDay('2027-01-31', '2027-01-05', 'fund', open), '2027-01-25');
  assert.equal(lastDay('2027-01-06', '2027-01-05', 'stock', open), null);
  for (let d = 10; d < 29; d++) { const by = `2027-01-${d}`, t = lastDay(by, '2027-01-05', 'stock', open)!; assert.ok(moneyDays(t, 'stock', open).bank <= by); }
});

test('a tax-saving fund’s units open after three years', () => {
  assert.deepEqual(unlocked([buy(10, 1, '2024-01-05'), buy(5, 1, '2024-01-06'), buy(5, 1, '2025-01-06')], '2027-01-05'), { qty: 10, next: '2027-01-06' });
  assert.deepEqual(unlocked([buy(10, 1, '2020-01-05')], '2027-01-05'), { qty: 10, next: null });
});

// ── how much of the whole ──

test('its part of everything', () => {
  assert.deepEqual(partOfAll(50_000, 30_000, 100_000), { now: 0.5, moved: 0.2, spent: 20_000 / 70_000 });
  assert.deepEqual(partOfAll(100_000, 100_000, 100_000), { now: 1, moved: 0, spent: 0 });
  assert.equal(partOfAll(50_000, 0, 40_000), null);
  assert.equal(qtyForPart(0.25, 50_000, 100_000, 99, 1), 253); // 25,000 over, and 252 shares are only 24,948
  assert.equal(qtyForPart(0.25, 20_000, 100_000, 99, 1), 0);
  assert.equal(newMoneyForPart(0.25, 50_000, 100_000), 100_000);
});

// ── the company's side ──

test('a move is taken from the last close on or before the day', () => {
  const p = ['2026-01-02', '2026-01-09', '2026-01-16'].map((d, i) => ({ t: Date.parse(`${d}T10:00:00Z`) / 1000, close: 100 + i * 10 }));
  close(moveSince(p, '2026-01-05')!, 20, 1e-9);
  close(moveSince(p, '2026-01-09')!, (120 / 110 - 1) * 100, 1e-9);
  assert.equal(moveSince(p, '2026-01-01'), null);
  assert.equal(moveSince(p, '2026-01-16'), null);
  assert.equal(moveSince(null, '2026-01-16'), null);
});

test('whether it was the market, its kind or the company', () => {
  const say = (share: number, market: number | null, sector?: number) => movesText({ share, market, sector: sector === undefined ? null : { name: 'NIFTY IT', pct: sector } }, 'Since 3 Jan 2026');
  assert.deepEqual(say(-20, -18), ['Since 3 Jan 2026 the price fell 20%. Over the same days NIFTY 50 fell 18%.', 'The whole market went about as far the same way, so most of this move wasn’t about the company.']);
  assert.match(say(-20, -2, -19)[1], /Companies of its kind/);
  assert.match(say(-20, 5, 3)[1], /company’s own/);
  assert.equal(say(-20, null).length, 1);
  assert.equal(say(1, 1).length, 1);
  assert.deepEqual(movesText({ share: null, market: 1, sector: null }, ''), []);
});

test('results, and how much of it changes hands', () => {
  const q = (period_end: string, revenue: number | null, net_profit: number | null) => ({ period_end, revenue, net_profit, eps: null, margin_pct: null });
  assert.deepEqual(resultsText({ quarters: [q('2025-09-30', 900, 120), q('2026-09-30', 1000, 90.4), q('2026-06-30', 1, 1)] }),
    { text: 'In the three months to Sep 2026 it made ₹90.4 crore on ₹1,000 crore of sales. A year before, it made ₹120 crore on ₹900 crore of sales.', down: true });
  assert.match(resultsText({ quarters: [q('2026-09-30', null, -5)] })!.text, /^In the three months to Sep 2026 it lost ₹5 crore\.$/);
  assert.equal(resultsText({ quarters: [] }), null);
  assert.deepEqual(tradedText({ typical: 2e6, sessions: 60, days_traded: 57 }, 1e6), { text: 'About ₹20 lakh of it changes hands on a usual day. It traded on 57 of the last 60 days. Yours would be about 50% of that.', quiet: true });
  assert.deepEqual(tradedText({ typical: 5e9, sessions: 60, days_traded: 60 }, 1e5), { text: 'About ₹500 crore of it changes hands on a usual day. Yours is a tiny part of that.', quiet: false });
  assert.match(tradedText({ typical: 1e5, sessions: 60, days_traded: 60 }, 3e5)!.text, /Yours would be more than all of that/);
  assert.deepEqual(companyFacts(null, null), []);
});

// ── words, saving and links ──

test('neither “sell” nor “hold” is ever the advice', () => {
  const said = [...WHYS.flatMap(w => [w.label, w.about]), ...WHYS.flatMap(w => [lookFor(w.id, 'stock'), lookFor(w.id, 'fund')]).flatMap(l => [l.title, ...l.lines])].join(' ');
  assert.doesNotMatch(lookFor('rose', 'fund').lines.join(' '), /company/);
  assert.doesNotMatch(said, /sell (it|now|some|all)|you should (sell|keep|hold|buy)|don’t sell|keep it|hold on|hold it|stay invested|recommend|best/i);
  assert.deepEqual(Object.keys(LOOK).sort(), WHYS.map(w => w.id).sort());
});

test('what was saved comes back, and damage costs only the damaged part', () => {
  const s: Saved = { ...emptySaved(), step: 'bank', why: 'need', by: '2027-02-01', need: 5000, qty: 5, total: 1e5, others: { short: -5, long: 7 }, load: { pct: 1, days: 365 }, days: 3,
    what: { kind: 'fund', name: 'A fund', price: 12, tax: 'equity', code: 5, plan: 'regular', category: 'Flexi Cap', at: '2027-01-04', held: 2 }, buys: [buy(10, 10, '2026-01-01')] };
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  assert.deepEqual(parseSaved('{'), emptySaved());
  assert.deepEqual(parseSaved(null), emptySaved());
  const bad = parseSaved(JSON.stringify({ ...s, why: 'x', load: { pct: 50, days: 1 }, qty: 11, by: '2027-02-31' }));
  assert.deepEqual([bad.step, bad.why, bad.load, bad.qty, bad.by], ['bank', null, null, null, null]);
  assert.equal(parseSaved(JSON.stringify({ ...s, buys: [] })).step, 'what');
  assert.equal(parseSaved(JSON.stringify({ ...s, what: { ...s.what, price: -1 } })).what, null);
  for (const tax of ['equity', 'listedDebt', 'listed'] as const) assert.equal(parseSaved(JSON.stringify({ ...s, what: { kind: 'etf', name: 'An ETF', symbol: 'AN', price: 10, tax } })).what?.tax, tax);
  assert.equal(STEPS.length, 6);
});

test('a link keeps the company, the holding and the goal out of what a server sees', () => {
  for (const o of [{}, { held: 3 }, { symbol: 'M&M' }, { goal: 2 }]) {
    const u = new URL(sellHref(o), 'https://x.in');
    assert.equal(u.pathname + u.search, '/sell');
    assert.deepEqual(fromHash(u.hash), o);
  }
  assert.deepEqual(fromHash('#own=-1&s=<b>&goal=1e5'), {});
});


test('a fund beside its kind', () => {
  const weekly = [['2026-01-02', 10], ['2026-01-09', 11], ['2026-01-16', 12]].map(([date, nav]) => ({ date: date as string, nav: nav as number }));
  const m = fundMoves({ weekly, average: { name: 'x', values: [100, 100, 110] }, nifty: null }, '2026-01-05')!;
  close(m.fund, 20, 1e-9); close(m.average!, 10, 1e-9);
  assert.deepEqual(fundMovesText(m, 'Since January'), ['Since January the value of one unit rose 20%.', 'The average fund of its kind rose 10% over the same weeks. So this one did 10 points better than its kind.']);
  assert.equal(fundMoves({ weekly }, '2025-12-01'), null);
  assert.equal(fundMoves({ weekly }, '2026-01-16'), null);
  assert.deepEqual(fundMovesText(null, ''), []);
});

test('a goal, before and after', () => {
  assert.equal(goalLine({ name: 'College', has: 200_000, cost: 800_000 }, 50_000, v => `₹${v}`),
    'It belongs to your goal, College. By your last update that has ₹200000, or 25% of what it will cost. If you take ₹50000 out of it, it has ₹150000, or 19%.');
  assert.match(goalLine({ name: 'x', has: 10, cost: 100 }, 50, String), /it has 0, or 0%\.$/);
});

test('what is left is placed once: what they need, the emergency fund, the rest', () => {
  assert.deepEqual(placeMoney(100_000, 30_000, 50_000), { need: 30_000, fund: 50_000, rest: 20_000 });
  assert.deepEqual(placeMoney(100_000, null, 0), { need: 0, fund: 0, rest: 100_000 });
  assert.deepEqual(placeMoney(20_000, 30_000, 50_000), { need: 20_000, fund: 0, rest: 0 });
  const r = dice(17);
  for (let i = 0; i < 2000; i++) {
    const keep = Math.round(r() * 1e8) / 100, p = placeMoney(keep, r() < 0.3 ? null : r() * 1e6, r() * 5e5 - 1e5);
    close(p.need + p.fund + p.rest, keep, 0.011);
    assert.ok(p.need >= 0 && p.fund >= 0 && p.rest >= 0);
  }
});
