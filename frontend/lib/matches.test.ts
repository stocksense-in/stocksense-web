// node --test lib/matches.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buysLine, bySize, checkWords, lookCloser, profileLine, removalWords, SMALL_RISKS } from './matches.ts';
import { sizeOf } from './screens.ts';
import { ODD, type Candidate, defaultProfile, HORIZONS, pick, RULES } from './profile.ts';

const stock = (over: Partial<Candidate> = {}): Candidate => ({
  symbol: 'A', name: 'A Ltd', sector: 'it', sector_label: 'IT Services', market_cap: 50_000, price: 100,
  pe: 15, roe: 20, de: 0.1, margin: 18, promoter: 55, cagr: 12, score: 70, ...over,
});

test('the checks in words are the ones the rules hold', () => {
  assert.deepEqual(checkWords(RULES.conservative), ['Large companies', 'Score 60 or more', 'Debt 0.5× equity or less', 'No pledged shares', 'No red flags']);
  assert.ok(!checkWords(RULES.moderate, true).some(w => /debt/i.test(w)));
  assert.equal(checkWords(RULES.moderate)[0], 'Large or mid-sized');
  assert.deepEqual(checkWords(RULES.aggressive), ['Worth ₹5,000 crore or more', 'Score 50 or more', 'No red flags']);
});

test('the profile reads as one line', () => {
  const p = defaultProfile();
  const h = HORIZONS.find(x => x.id === p.horizon)!.label;
  assert.equal(profileLine(p, RULES[p.risk].label, h, []), 'Balanced growth, 3 years, ₹1,00,000, any sector');
  assert.match(profileLine(p, 'Balanced growth', h, ['Banking', 'FMCG']), /Banking, FMCG$/);
});

test('what the money buys, or that one share is too much', () => {
  assert.deepEqual(buysLine(8, 1115, 10_000), { main: '₹10,000 buys 8 shares', sub: '₹8,920 at today’s price' });
  assert.equal(buysLine(1, 9_000, 10_000).main, '₹10,000 buys 1 share');
  assert.deepEqual(buysLine(0, 12_400, 10_000), { main: 'One share costs ₹12,400', sub: 'More than your ₹10,000' });
  assert.equal(buysLine(0, null, 10_000).main, 'No price today');
  assert.equal(buysLine(8, 1115, 10_000, '23 Nov').sub, '₹8,920 at the price of 23 Nov');
  assert.equal(buysLine(0, null, 10_000, '23 Nov').main, 'No price');
});

test('what would remove a company starts with its nearest limit and always ends with the filings', () => {
  const [m] = pick([stock({ score: 56 })], defaultProfile());
  const words = removalWords(m.removal, true);
  assert.match(words[0], /^Its score falls below 55 \(now 56\)/);
  assert.match(words.at(-1)!, /red flag.*pledge shares$/);
  assert.doesNotMatch(removalWords([], false)[0], /pledge/);
});

test('splitting by size keeps every match and its order', () => {
  const all = pick([stock({ symbol: 'S', score: 80 }), stock({ symbol: 'L', market_cap: 200_000, score: 75 }), stock({ symbol: 'M', score: 60, sector: 'fmcg' })], defaultProfile());
  const { rest, title, large } = bySize(all, sizeOf);
  assert.deepEqual(rest.map(m => m.stock.symbol), ['S', 'M']);
  assert.deepEqual(large.map(m => m.stock.symbol), ['L']);
  assert.equal(title, 'Mid-sized companies'); // both are worth ₹50,000 crore, which the screener calls mid-sized
});

test('a list is called what the sizes in it are called everywhere else', () => {
  const titled = (...caps: number[]) => bySize(caps.map(market_cap => ({ stock: stock({ market_cap }), reasons: [], shares: 1, removal: [] })), sizeOf).title;
  assert.equal(titled(29_999, 200_000), 'Small companies');
  assert.equal(titled(30_000, 99_999), 'Mid-sized companies');
  assert.equal(titled(6_000, 60_000), 'Mid-sized and small companies');
});

test('nothing here sounds like a tip', () => {
  const words = JSON.stringify([SMALL_RISKS, Object.values(RULES).map(checkWords)]);
  assert.doesNotMatch(words, /\b(best|top|recommend|premium)/i);
});

test('figures too good to take at face value are pointed out', () => {
  assert.deepEqual(lookCloser(stock(), false), []);
  assert.deepEqual(lookCloser(stock({ roe: null, cagr: null, margin: null }), false), []);
  // The limits are the ones past which lib/profile.ts stops calling a figure a reason.
  assert.equal(lookCloser(stock({ ...ODD }), false).length, 3);
  assert.equal(lookCloser(stock({ roe: ODD.roe - 1, cagr: ODD.cagr - 1, margin: ODD.margin - 1 }), false).length, 0);
  const odd = lookCloser(stock({ cagr: 845, margin: 92, roe: 88 }), false);
  assert.equal(odd.length, 3);
  assert.match(odd[0], /845% a year/);
  assert.equal(lookCloser(stock({ margin: 92 }), true).length, 0); // a lender's margin isn't comparable
});

test('a one-off gain is named in one sentence, in place of the guess about its figures', () => {
  const gain = { text: 'Its profit over four quarters holds ₹6.0 crore of gains the company files as exceptional, in the quarter to June 2026. That makes its net margin look better than its ordinary business.', figures: { margin: {} } };
  assert.deepEqual(lookCloser(stock({ margin: 80, one_off_gain: gain }), false), ['Its profit over four quarters holds ₹6.0 crore of gains the company files as exceptional, in the quarter to June 2026']);
  assert.equal(lookCloser(stock({ margin: 80, roe: 90, one_off_gain: gain }), false).length, 2); // the return on equity is odd for another reason
});
