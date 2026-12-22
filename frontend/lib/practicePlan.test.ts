// node --test lib/practicePlan.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { categories, directShare, mix } from './goals.ts';
import { allocate, apportion, basket, STOCKS, type Slice } from './invest.ts';
import { charges, fundStamp, MIN_FUND_ORDER, newPortfolio, placeAll, valuation } from './paper.ts';
import { fits, reviewPlan, scaled, totalOf, type Found, type PlanShares, type Tools } from './practicePlan.ts';

const T0 = new Date('2026-12-22T05:00:00Z');
const tools: Tools = { apportion, basket, fee: v => charges('BUY', v).total, stamp: fundStamp };
const r2 = (x: number) => Math.round(x * 100) / 100;

/** The plan the page makes for a lump sum, with the same functions. */
function planFor(amount: number, years = 7): Slice[] {
  const target = mix(years, 'moderate');
  const share = directShare(years, 'moderate', amount * target.equity, 0);
  return allocate({ mode: 'once', mix: target, kinds: categories(years, 'moderate'), amount, emergencyGap: 0, stocksShare: share }).slices;
}

const NAVS = [17.0122, 23.0083, 181.24, 3734.35, 47.4301, 117.21];
const COMPANIES = [612.35, 1115.2, 301.05, 868.9, 2431.7, 94.6, 1780, 455.5].map((price, i) => ({ symbol: `S${i}`, name: `Company ${i}`, sector: `Sector ${i}`, price }));

const fund = (i: number, min: number | null = 100) => ({ code: 100_000 + i, name: `Fund ${i}`, category: 'x', nav: NAVS[i % NAVS.length], navDate: '2026-12-18', min });
const shares = (over: Partial<PlanShares> = {}): PlanShares => ({ companies: COMPANIES.slice(0, 5), holdings: 5, ...over });
const all = (slices: Slice[]): Record<string, Found> => Object.fromEntries(slices.map((s, i) => [s.kind, s.kind === STOCKS ? shares() : fund(i)]));

for (const amount of [100_000, 500_000]) {
  test(`a lump sum of ₹${amount.toLocaleString('en-IN')} adds up to the paisa, on the sheet and in the portfolio`, () => {
    const slices = planFor(amount);
    const r = reviewPlan(slices, all(slices), tools);
    assert.equal(r.total, amount);
    assert.equal(r2(r.funds + r.shares + r.charges + r.kept), amount);
    assert.equal(slices.some(s => s.kind === STOCKS), r.lines.some(l => l.is === 'shares'));
    if (amount === 500_000) assert.ok(r.shares > 0); // large enough for shares of its own
    const placed = placeAll(newPortfolio(T0, amount), r.orders, T0);
    assert.ok(placed.ok, JSON.stringify(placed));
    const p = placed.portfolio;
    assert.equal(p.cash, r.kept);
    const v = valuation(p, Object.fromEntries(COMPANIES.map(c => [c.symbol, c.price])));
    assert.equal(v.charges, r.charges);
    // cash + holdings + charges; each fund's units are kept to a millionth, so a paisa each at most
    assert.ok(Math.abs(p.cash + v.market! + v.charges - amount) <= 0.01 * slices.length, String(p.cash + v.market! + v.charges));
  });
}

test('a smaller size keeps the proportions and adds up', () => {
  const slices = planFor(500_000);
  const small = scaled(slices, 88_988.05, apportion);
  assert.equal(totalOf(small), 88_988);
  small.forEach((s, i) => assert.ok(Math.abs(s.amount / 88_988 - slices[i].amount / 500_000) < 2 / 88_988));
  const r = reviewPlan(small, all(small), tools);
  assert.equal(r.total, 88_988);
  assert.ok(placeAll(newPortfolio(T0, 88_988.05), r.orders, T0).ok);
});

test('how much of a plan the cash can practise', () => {
  const slices = planFor(500_000);
  assert.equal(fits(slices, 600_000, MIN_FUND_ORDER, apportion), 500_000);
  assert.equal(fits(slices, 500_000, MIN_FUND_ORDER, apportion), 500_000);
  assert.equal(fits(slices, 60_000.9, MIN_FUND_ORDER, apportion), 60_000);
  assert.equal(fits(slices, 300, MIN_FUND_ORDER, apportion), 0); // parts under the smallest order
  assert.equal(fits(slices, 0, MIN_FUND_ORDER, apportion), 0);
});

test('what did not load, or did not pass, stays in cash and says so', () => {
  const slices = planFor(500_000);
  const [first, second] = slices;
  const found = { ...all(slices), [first.kind]: 'failed' as const, [second.kind]: 'none' as const };
  const r = reviewPlan(slices, found, tools);
  assert.equal(r.failed, true);
  assert.equal(r.total, 500_000);
  assert.deepEqual(r.lines.filter(l => l.is === 'cash' && l.why !== 'whole-shares').map(l => [l.kind, l.amount]), [[first.kind, first.amount], [second.kind, second.amount]]);
  const waiting = reviewPlan(slices, { ...all(slices), [first.kind]: undefined }, tools);
  assert.equal(waiting.loading, true);
});

test('fewer companies passing than planned is said, and their money stays', () => {
  const one: Slice[] = [{ asset: 'stocks', kind: STOCKS, amount: 55_000, why: '', merged: [] }];
  const left = (n: number) => reviewPlan(one, { [STOCKS]: { companies: COMPANIES.slice(0, n), holdings: 5 } }, tools).lines.at(-1)!;
  const four = left(4), five = left(5);
  assert.ok(four.is === 'cash' && four.amount > 11_000);
  assert.deepEqual(four.is === 'cash' && four.passed, { n: 4, of: 5 });
  assert.ok(five.is === 'cash' && five.passed === undefined);
});

test('a share without a price, or dearer than its part, is not bought and its money stays', () => {
  const one: Slice[] = [{ asset: 'stocks', kind: STOCKS, amount: 20_000, why: '', merged: [] }];
  const companies = [{ ...COMPANIES[0], price: null }, { ...COMPANIES[1], price: 90_000 }, { ...COMPANIES[2], price: 100 }];
  const r = reviewPlan(one, { [STOCKS]: { companies, holdings: 2 } }, tools);
  assert.deepEqual(r.lines.map(l => l.is), ['shares', 'cash']);
  const buy = r.lines[0];
  const left = r.lines[1];
  assert.deepEqual(left.is === 'cash' && left.dear, { names: ['Company 1'], each: 6_666 }); // the one without a price isn't called dear
  assert.ok(buy.is === 'shares' && buy.order.qty === 66 && buy.order.stopPct === null); // a third of ₹20,000
  assert.equal(r.total, 20_000);
  assert.equal(reviewPlan(one, { [STOCKS]: { companies: [], holdings: 2 } }, tools).kept, 20_000);
  assert.deepEqual(reviewPlan(one, { [STOCKS]: { companies: [], holdings: 2, partial: true } }, tools).lines.map(l => l.is === 'cash' && l.why), ['failed']);
});

test('a monthly plan saves up for shares, then buys one company with the whole part', () => {
  const month: Slice[] = [{ asset: 'stocks', kind: STOCKS, amount: 12_000, why: '', merged: [] }];
  const saving = reviewPlan(month, { [STOCKS]: shares({ every: 3 }) }, tools);
  assert.deepEqual(saving.lines.map(l => l.is === 'cash' && l.why), ['saving']);
  const now = reviewPlan(month, { [STOCKS]: shares({ every: 1 }) }, tools);
  assert.deepEqual(now.orders.map(o => o.is === 'shares' && [o.symbol, o.qty]), [['S0', 19]]);
  assert.equal(now.total, 12_000);
});

test('a fund whose real minimum is above the part is still practised, and flagged', () => {
  const s: Slice[] = [{ asset: 'gold', kind: 'g', amount: 2_000, why: '', merged: [] }];
  const line = (min: number | null) => { const l = reviewPlan(s, { g: fund(0, min) }, tools).lines[0]; return l.is === 'fund' ? l.belowMin : undefined; };
  assert.equal(line(5_000), 5_000);
  assert.equal(line(2_000), null);
  assert.equal(line(null), null);
});
