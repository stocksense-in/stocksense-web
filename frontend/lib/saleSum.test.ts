// node --test lib/saleSum.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buy, CHARGES, newPortfolio, sell } from './paper.ts';
import { saleSum, saleSumWords, taxSumWords } from './saleSum.ts';

const at = new Date('2027-01-04T05:00:00Z');
const sold = (qty: number, paid: number, price: number) => {
  const b = buy(newPortfolio(at), { symbol: 'A', qty, price: paid }, at);
  assert.ok(b.ok);
  const s = sell(b.portfolio, 'A', qty, price, at);
  assert.ok(s.ok);
  return { sum: saleSum(qty, price, paid, s.trade.pnl as number), charges: b.trade.charges + s.trade.charges, pnl: s.trade.pnl as number };
};

test('what the price did and what the charges took add up to what the sale made', () => {
  for (const [qty, paid, price] of [[6, 297.25, 297.25], [2, 100, 130], [200, 320, 297.25]]) {
    const { sum, charges, pnl } = sold(qty, paid, price);
    assert.ok(Math.abs(sum.price - sum.charges - pnl) < 0.011);
    assert.ok(Math.abs(sum.charges - charges) < 0.02);
  }
});

test('a small sale at an unmoved price says that one fee took it, and a large one doesn’t', () => {
  const small = saleSumWords(sold(6, 297.25, 297.25).sum, CHARGES.dp);
  assert.match(small, /^The price hasn’t moved since you bought, and charges for buying and selling took ₹20\. Nearly all .* about ₹16 /);
  const large = saleSumWords(sold(200, 320, 297.25).sum, CHARGES.dp);
  assert.match(large, /^The price alone lost ₹4,550, and charges .* took ₹\d+\.$/);
  assert.match(saleSumWords({ price: 40, charges: 0 }, CHARGES.dp), /^The price alone made ₹40\.$/);
});

test('the gain for tax is said as a sum that adds up', () => {
  const parts = [{ value: 2972.5, cost: 2800, fees: 16.1, gain: 156.4 }];
  assert.equal(taxSumWords(parts, 2.97), 'For tax, that is the ₹2,973 it sells for, less the ₹2,800 you paid and ₹16 of charges. Another ₹3, a tax on the sale itself called STT, doesn’t count.');
  assert.equal(taxSumWords([{ value: 100, cost: 90, fees: 0, gain: 10 }], 0), 'For tax, that is the ₹100 it sells for, less the ₹90 you paid.');
});
