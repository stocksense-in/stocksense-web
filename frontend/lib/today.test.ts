import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Alert, IndexQuote } from './api.ts';
import { daySentence, endsOf, largestDeals, newestAlerts, scoreVerdict } from './today.ts';

const nifty = (change_pct: number | null): IndexQuote[] => [{ symbol: 'NIFTY50', label: 'NIFTY 50', price: 25000, change_pct, updated_at: null }];
const deal = (symbol: string, date: string, value: number, text: string): Alert => ({ symbol, date, value, text, kind: 'big_deal' });

test('score bands match the API', () => {
  assert.deepEqual([65, 64, 45, 44, 0, null].map(scoreVerdict), ['Strong', 'Fair', 'Fair', 'Weak', 'Weak', null]);
});

test('the day in a sentence', () => {
  assert.equal(daySentence(nifty(-0.66), { advancers: 100, decliners: 200, unchanged: 5 }), 'NIFTY 50 fell 0.66%, and more stocks fell than rose.');
  assert.equal(daySentence(nifty(0.4), { advancers: 100, decliners: 200, unchanged: 5 }), 'NIFTY 50 rose 0.40%, but more stocks fell than rose.');
  assert.equal(daySentence(nifty(0), { advancers: 5, decliners: 5, unchanged: 0 }), 'NIFTY 50 was flat, and as many stocks rose as fell.');
  assert.equal(daySentence(nifty(null), { advancers: 2, decliners: 1, unchanged: 0 }), 'More stocks rose than fell.');
  assert.equal(daySentence(nifty(1), undefined), 'NIFTY 50 rose 1.00%.');
  assert.equal(daySentence(null, undefined), null);
});

test('newest alert per company', () => {
  const m = newestAlerts([deal('A', '2026-12-22', 1, 'new'), deal('B', '2026-12-22', 1, 'only'), deal('A', '2026-12-21', 1, 'old')]);
  assert.equal(m.get('A')?.alert.text, 'new');
  assert.equal(m.get('A')?.more, 1);
  assert.equal(m.get('B')?.more, 0);
});

test('largest deals of the latest day', () => {
  const r = largestDeals([
    deal('OLD', '2026-12-18', 900, 'X bought 1'), deal('A', '2026-12-19', -50, 'Fund One sold 2 in a block deal'), deal('B', '2026-12-19', 20, 'Fund Two bought 3'),
  ], 5);
  assert.equal(r?.date, '2026-12-19');
  assert.deepEqual(r?.deals.map(d => [d.symbol, d.investor, d.bought, d.crore, d.block]), [['A', 'Fund One', false, 50, true], ['B', 'Fund Two', true, 20, false]]);
  assert.equal(largestDeals([], 5), null);
  // Funds buy in on the day a company lists, before we have a page about it. An older API doesn't say.
  assert.deepEqual(largestDeals([{ ...deal('NEW', '2026-12-19', 90, 'X bought 1'), known: false }, deal('A', '2026-12-19', 50, 'X bought 1')], 5)?.deals.map(d => d.known), [false, true]);
});

test('both ends of a list, never twice', () => {
  assert.deepEqual(endsOf([1, 2, 3, 4, 5], 2), [1, 2, 4, 5]);
  assert.deepEqual(endsOf([1, 2, 3], 2), [1, 2, 3]);
});
