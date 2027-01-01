// node --test lib/invest.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Fund, Pick } from './funds.ts';
import { categories, directShare, mix, type Risk } from './goals.ts';
import {
  allocate, apportion, basket, choose, effectiveMix, fullSplitFrom, horizonFor, MIN_POSITION, MIN_SLICE, planSentence, roughly,
  STOCKS, stockRhythm, yearsFor,
  type Mode, type Slice, type Split,
} from './invest.ts';
import { MIN_POSITION as PROFILE_MIN_POSITION } from './profile.ts';
import { withoutCompanies } from './withoutCompanies.ts';

function split(mode: Mode, years: number, risk: Risk, stocksShare = 0): Split {
  return { mode, mix: mix(years, risk), kinds: categories(years, risk), stocksShare };
}
const brief = (xs: Slice[]) => xs.map(s => [s.kind, s.amount]);
const total = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount, 0);

test('₹1 lakh once, 10 years, moderate: the index fund is the core of the equity part', () => {
  const { slices, emergencyMonths } = allocate({ ...split('once', 10, 'moderate'), amount: 100_000, emergencyGap: 0 });
  // 70% equity over index (2 shares), flexi and mid cap (1 each); 25% corporate bonds; 5% gold
  assert.deepEqual(brief(slices), [
    ['Index Fund (NIFTY 50)', 35_000], ['Flexi Cap Fund', 17_500], ['Mid Cap Fund', 17_500],
    ['Corporate Bond Fund', 25_000], ['Gold ETF / Gold Fund', 5_000],
  ]);
  assert.equal(emergencyMonths, null);
  assert.match(slices[3].why, /Alternative: Banking and PSU Fund/);
});

test('₹1,000 a month is too little to split: it all goes to the largest part, and the page says from when it splits', () => {
  const s = split('monthly', 10, 'moderate');
  const { slices } = allocate({ ...s, amount: 1_000, emergencyGap: 0 });
  assert.deepEqual(brief(slices), [['Index Fund (NIFTY 50)', 1_000]]);
  assert.deepEqual([...slices[0].merged].sort(), ['Corporate Bond Fund', 'Flexi Cap Fund', 'Gold ETF / Gold Fund', 'Mid Cap Fund']);
  assert.equal(fullSplitFrom(s), 10_000); // gold is 5%, and 5% of ₹10,000 is the ₹500 minimum
  assert.equal(fullSplitFrom(split('once', 10, 'moderate')), 20_000);
  const at = allocate({ ...s, amount: 10_000, emergencyGap: 0 }).slices;
  assert.equal(at.length, 5);
  assert.ok(at.every(x => x.merged.length === 0 && x.amount >= MIN_SLICE.monthly));
});

test('the emergency fund comes first', () => {
  // once: everything goes to it until it's full
  assert.deepEqual(brief(allocate({ ...split('once', 10, 'moderate'), amount: 50_000, emergencyGap: 180_000 }).slices),
    [['Liquid Fund', 50_000]]);
  // monthly: half of each month until it's full, the rest follows the plan
  const { slices, emergencyMonths } = allocate({ ...split('monthly', 10, 'moderate'), amount: 10_000, emergencyGap: 60_000 });
  assert.equal(emergencyMonths, 12);
  assert.deepEqual(brief(slices), [
    ['Liquid Fund', 5_000],
    // ₹5,000 left: index 1,750 + gold 250 (too small, folded in) + 200 from rounding the others down
    ['Index Fund (NIFTY 50)', 2_200], ['Flexi Cap Fund', 800], ['Mid Cap Fund', 800], ['Corporate Bond Fund', 1_200],
  ]);
  // a small gap is filled in a month and only takes what it needs
  const small = allocate({ ...split('monthly', 10, 'moderate'), amount: 10_000, emergencyGap: 3_000 });
  assert.equal(small.emergencyMonths, 1);
  assert.equal(small.slices[0].amount, 3_000);
});

test('₹5 lakh once, 10 years, aggressive: 30% of the equity part in direct stocks', () => {
  const m = mix(10, 'aggressive');
  const share = directShare(10, 'aggressive', 500_000 * m.equity, 0);
  assert.equal(share, 0.3);
  const { slices } = allocate({ ...split('once', 10, 'aggressive', share), amount: 500_000, emergencyGap: 0 });
  assert.deepEqual(brief(slices), [
    ['Index Fund (NIFTY 50)', 132_300], ['Flexi Cap Fund', 66_100], ['Mid Cap Fund', 66_100], ['Small Cap Fund', 33_000],
    [STOCKS, 127_500], ['Corporate Bond Fund', 50_000], ['Gold ETF / Gold Fund', 25_000],
  ]);
});

test('a stock part too small for two ₹10,000 positions is folded into the equity funds', () => {
  const { slices } = allocate({ ...split('once', 10, 'moderate', 0.2), amount: 70_000, emergencyGap: 0 });
  assert.ok(!slices.some(s => s.kind === STOCKS));
  assert.ok(slices[0].merged.includes(STOCKS));
  assert.equal(MIN_POSITION, PROFILE_MIN_POSITION);
});

test('short horizons stay out of shares', () => {
  assert.deepEqual(brief(allocate({ ...split('monthly', 2, 'aggressive'), amount: 5_000, emergencyGap: 0 }).slices),
    [['Short Duration Fund', 5_000]]);
});

test('someone who would rather not pick companies gets that part in the index fund, to the rupee', () => {
  const { slices } = allocate({ ...split('once', 10, 'aggressive', 0.3), amount: 500_001, emergencyGap: 0 }), without = withoutCompanies(slices);
  const total = (s: typeof slices) => s.reduce((a, x) => a + x.amount, 0), stocks = slices.find(s => s.asset === 'stocks')!;
  assert.ok(stocks.amount > 0 && !without.some(s => s.asset === 'stocks'));
  assert.equal(total(without), 500_001);
  assert.equal(without.find(s => s.asset === 'equity')!.amount, slices.find(s => s.asset === 'equity')!.amount + stocks.amount);
  assert.equal(withoutCompanies(without), without);
});

test('every plan adds up to the amount, with no empty parts', () => {
  for (const mode of ['once', 'monthly'] as const) {
    for (const years of [1, 2, 4, 6, 10, 25]) {
      for (const risk of ['conservative', 'moderate', 'aggressive'] as const) {
        for (const amount of [0, 99, 750, 1_234, 9_999, 25_000, 333_333, 2_000_000]) {
          for (const gap of [0, 40_000]) {
            const m = mix(years, risk);
            const share = directShare(years, risk, mode === 'once' ? amount * m.equity : 0, mode === 'monthly' ? amount * m.equity : 0);
            const { slices } = allocate({ ...split(mode, years, risk, share), amount, emergencyGap: gap });
            assert.equal(total(slices), amount, `${mode} ${years}y ${risk} ₹${amount} gap ${gap}`);
            assert.ok(slices.every(s => s.amount > 0));
          }
        }
      }
    }
  }
});

test('the mix the plan ends up with', () => {
  const { slices } = allocate({ ...split('once', 10, 'moderate'), amount: 100_000, emergencyGap: 0 });
  const m = effectiveMix(slices);
  assert.deepEqual([m.equity, m.gold].map(x => Math.round(x * 100)), [70, 5]);
  assert.equal(Math.round(effectiveMix(allocate({ ...split('monthly', 10, 'moderate'), amount: 1_000, emergencyGap: 0 }).slices).equity * 100), 100);
  assert.deepEqual(effectiveMix([]), { equity: 0, debt: 1, gold: 0 });
});

test('monthly money for stocks is saved up and spent one stock at a time', () => {
  assert.deepEqual(stockRhythm(3_000), { every: 4, perBuy: 12_000 });
  assert.deepEqual(stockRhythm(12_000), { every: 1, perBuy: 12_000 });
  assert.deepEqual(stockRhythm(0), { every: 1, perBuy: 0 });
});

test('no part of a plan is too small for a fund of its own', () => {
  for (const mode of ['once', 'monthly'] as const) for (const years of [1, 4, 7, 15]) for (const risk of ['conservative', 'moderate', 'aggressive'] as const) {
    for (const amount of [2_000, 5_000, 50_000, 500_000]) {
      const { slices } = allocate({ ...split(mode, years, risk), amount, emergencyGap: 0 });
      assert.equal(slices.reduce((a, s) => a + s.amount, 0), amount);
      for (const s of slices) assert.ok(s.amount >= MIN_SLICE[mode], `${amount} ${mode} ${years} ${risk}: ${s.kind} ${s.amount}`);
    }
  }
});

test('the first fund whose minimum the part meets', () => {
  const fund = (code: number, min: number | null) => ({ code, name: `F${code}`, min_investment: min }) as Fund;
  const picks: Pick[] = [{ fund: fund(1, 5_000), reason: '' }, { fund: fund(2, 500), reason: '' }];
  assert.equal(choose(picks, 1_000)?.pick.fund.code, 2);
  assert.deepEqual(choose(picks, 100), { pick: picks[0], belowMin: true });
  assert.equal(choose(picks, 5_000)?.pick.fund.code, 1);
  assert.equal(choose([{ fund: fund(3, null), reason: '' }], 100)?.belowMin, false);
  assert.equal(choose([], 1_000), null);
});

test('horizons and years', () => {
  assert.deepEqual(['3m', '1y', '3y', '5y'].map(h => yearsFor(h as never)), [1, 1, 3, 7]);
  assert.deepEqual([0, 1, 4, 5, 20].map(horizonFor), ['3m', '1y', '3y', '5y', '5y']);
});

test('parts shared out in steps add up to the total', () => {
  assert.deepEqual(apportion([0.55, 0.35, 0.1], 22_500, 100), [12_400, 7_900, 2_200]);
  assert.deepEqual(apportion([1, 1, 1], 100), [34, 33, 33]);
  assert.deepEqual(apportion([0, 0], 100), [0, 0]);
  assert.deepEqual(apportion([3, 1], 1_050, 100), [850, 200]);
  for (const total of [100, 700, 12_300]) assert.equal(apportion([0.7, 0.25, 0.05], total, 100).reduce((a, v) => a + v, 0), total);
});

test('an estimate is given to three figures', () => {
  assert.deepEqual([0, 107.3, 148_731, 1_234_567].map(roughly), [0, 107, 149_000, 1_230_000]);
});

test('the plan in a sentence: debts, then the emergency fund, then what is invested', () => {
  const money = (v: number) => `₹${v}`;
  const at = (amount: number, emergencyGap: number, mode: Mode = 'once', years = 10) => ({ mode, slices: allocate({ ...split(mode, years, 'moderate'), amount, emergencyGap }).slices });
  assert.equal(planSentence(at(100_000, 0), money), 'Invest ₹100000: ₹70000 in shares, ₹25000 in bonds and ₹5000 in gold.');
  assert.equal(planSentence(at(100_000, 60_000), money), 'Put ₹60000 aside for emergencies first, and invest ₹40000.');
  assert.equal(planSentence(at(10_000, 60_000, 'monthly'), money), 'Put ₹5000 a month aside for emergencies first, and invest ₹5000 a month.');
  assert.equal(planSentence(at(100_000, 0, 'once', 1), money), 'Invest all ₹100000 in bonds.');
  assert.match(planSentence(at(100_000, 200_000), money), /^All of this goes to your emergency fund/);
  assert.equal(planSentence({ ...at(100_000, 60_000), owes: true }, money), 'Pay off your card or loan first. After that, put ₹60000 aside for emergencies first, and invest ₹40000.');
});

test('a basket holds whole shares only, and shares, charges and cash left add up to the budget', () => {
  const fee = (v: number) => v * 0.0012;
  const b = basket([{ price: 100, shares: 100 }, { price: 3_333, shares: 3 }, { price: 25_000, shares: 0 }], 20_000, fee);
  assert.deepEqual(b.shares, [99, 3, 0]); // 100 shares would leave nothing for the charges
  assert.ok(b.left >= 0);
  assert.ok(Math.abs(b.cost + b.fees + b.left - 20_000) < 1e-6);
  assert.deepEqual(basket([{ price: 50_000, shares: 0 }], 10_000, fee), { shares: [0], cost: 0, fees: 0, left: 10_000 });
});
