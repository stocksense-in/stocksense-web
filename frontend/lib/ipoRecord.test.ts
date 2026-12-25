// node --test lib/ipoRecord.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { IpoRecord, IpoSpread, Listing } from './api.ts';
import { bandRows, became, headline, inHundred, latest, outcomeOf, skewed, underWater } from './ipoRecord.ts';

const doc = JSON.parse(readFileSync(new URL('../../backend/data/ipo_record.json', import.meta.url), 'utf8')) as IpoRecord;
const spread: IpoSpread = { n: 200, p10: -0.1, p25: 0, p50: 0.1, p75: 0.3, p90: 0.6, mean: 0.2, below: 50, bands: [0, 10, 40, 80, 30, 30, 10] };
const board = { issues: 200, first: '2016-02-01', last: '2026-12-01', gone: 2, day_one: spread, years: [], after: {
  '1y': { stopped: 1, allotted: { ...spread, n: 150, below: 60, index_p50: 0.05, behind: 70 }, bought: { ...spread, n: 150, below: 80, index_p50: 0.05, behind: 90 } } } };

test('the bands are named from their edges, losses first', () => {
  assert.deepEqual(bandRows([1, 2, 3, 4, 5, 6, 7], [-0.5, -0.2, 0, 0.2, 0.4, 1]).map(r => [r.label, r.n, r.loss]), [
    ['Lost more than 50%', 1, true], ['Lost 20% to 50%', 2, true], ['Lost up to 20%', 3, true],
    ['Level, or up to 20% up', 4, false], ['Up 20% to 40%', 5, false], ['Up 40% to 100%', 6, false], ['More than doubled', 7, false],
  ]);
});

test('the first day counts losers, then big winners; later periods count those behind the index', () => {
  assert.equal(headline(board, 'day', 'bought', 'Nifty 500'), 'Of 200 IPOs, 50 ended the first day below the issue price. 40 ended it 40% or more above, which is 20 in 100.');
  assert.equal(headline(board, '1y', 'allotted', 'Nifty 500'), 'Of 150 IPOs, 60 were worth less than you’d have paid a year later, and 70 had done worse than the Nifty 500.');
  assert.match(headline(board, '1y', 'bought', 'Nifty 500')!, /80 were worth less .* 90 had done worse/);
  assert.equal(headline(board, '3y', 'bought', 'Nifty 500'), null);
  assert.equal(outcomeOf(board, '6m', 'allotted'), null);
});

test('a share of a hundred is never rounded to none', () => {
  assert.equal(inHundred(161, 582), '28 in 100');
  assert.equal(inHundred(1, 500), 'fewer than 1 in 100');
  assert.equal(inHundred(0, 500), 'none');
});

test('what an amount became, to the nearest ₹100', () => {
  assert.equal(became(15_000, -0.087), 13_700);
  assert.equal(became(15_000, 0.114), 16_700);
  assert.equal(became(200_000, -0.522), 95_600);
});

test('an average carried by a few winners is flagged', () => {
  assert.equal(skewed(spread), true);
  assert.equal(skewed({ ...spread, mean: 0.12 }), false);
});

test('a listing without a price of ours uses the exchange’s close, and unknown issue prices aren’t counted', () => {
  const l = (more: Partial<Listing>): Listing => ({ symbol: 'A', name: 'A', board: 'sme', listed: '2026-12-01', issue_price: 100, price: null, return_pct: null, ...more });
  assert.deepEqual(latest(l({ price: 80, close: 120 })), { price: 80, pct: -19.999999999999996 });
  assert.equal(latest(l({ close: 120 }))!.price, 120);
  assert.equal(latest(l({})), null); // an older API sends no close at all
  assert.deepEqual(underWater([l({ close: 90 }), l({ close: 110 }), l({ close: 90, issue_price: null }), l({})]), { known: 2, below: 1 });
});

test('the published file adds up, on both boards and in every period', () => {
  for (const b of Object.values(doc.boards)) {
    const all = [b.day_one, ...Object.values(b.after).flatMap(a => [a.allotted, a.bought])];
    for (const s of all) {
      assert.equal(s.bands.length, doc.bands.length + 1);
      assert.equal(s.bands.reduce((a, c) => a + c, 0), s.n);
      assert.equal(bandRows(s.bands, doc.bands).filter(r => r.loss).reduce((a, r) => a + r.n, 0), s.below);
    }
    // Years with fewer than ten issues are left out of the list by year, so it can only fall short.
    const missing = b.day_one.n - b.years.reduce((a, y) => a + y.n, 0);
    assert.ok(missing >= 0 && missing < 20);
    assert.ok(b.years.reduce((a, y) => a + y.over40, 0) <= b.day_one.bands.slice(-2).reduce((a, c) => a + c, 0));
  }
});
