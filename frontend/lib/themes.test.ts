// node --test lib/themes.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sizeOf } from './screens.ts';
import { countWords, filedOn, oldNews, priceWords, shareWords, sizeGroups, themeHref, themeId } from './themes.ts';

const at = (q: string) => themeId(new URLSearchParams(q));
const ev = (kind: string, source: string) => ({ kind, source, date: '2026-05-01', quote: 'q', link: null });
const pe = (median: number | null, counted = 20, without = 0) => ({ median, counted, without });

test('an address names a theme, or shows the list', () => {
  assert.equal(at('t=power-grid'), 'power-grid');
  assert.equal(at('t=Railways'), 'railways');
  assert.equal(at(''), null);
  assert.equal(at('t=../../x'), null);
  assert.equal(at(themeHref('water').split('?')[1]), 'water');
});

test('smaller companies come first, in the screener’s sizes', () => {
  const m = (symbol: string, market_cap: number | null) => ({ stock: { symbol, market_cap } }) as never;
  const groups = sizeGroups([m('BIG', 100_000), m('B', 900), m('NONE', null), m('MID', 30_000), m('A', 29_999)] as { stock: { symbol: string; market_cap: number | null } }[] as never, sizeOf) as unknown as { size: string; members: { stock: { symbol: string } }[] }[];
  assert.deepEqual(groups.map(g => [g.size, ...g.members.map(x => x.stock.symbol)]), [['small', 'B', 'A'], ['mid', 'MID'], ['large', 'BIG'], ['unknown', 'NONE']]);
});

test('a share is given only as firmly as the filing gives it', () => {
  const stock = { industry: 'Conglomerates' };
  assert.equal(shareWords({ share: 24, near: false, stock, evidence: [ev('share', 'Annual report 2025-26, page 132')] }).main, 'At least 24% of sales');
  assert.equal(shareWords({ share: 81.5, near: true, stock, evidence: [ev('share', 'Earnings call, page 7')] }).main, 'About 82% of sales');
  assert.equal(shareWords({ share: null, near: false, stock, evidence: [] }).sub, 'This may be only a part of what it does. Its industry: Conglomerates');
  assert.equal(shareWords({ share: null, near: true, stock: { industry: 'Railroads' }, evidence: [] }).sub, 'Its industry is close to this: Railroads');
  assert.equal(shareWords({ share: null, near: false, stock: { industry: null }, evidence: [] }).sub, 'This may be only a part of what it does');
});

test('old evidence says so', () => {
  assert.equal(filedOn('2024-03-19'), '19 Mar 2024');
  assert.equal(oldNews('2026-03-19', '2026-12-22'), null);
  assert.match(oldNews('2024-03-19', '2026-12-22')!, /^The newest filing that shows this is from 19 Mar 2024/);
});

test('the price of a theme is read against the market, with the count', () => {
  const dear = priceWords(pe(77.2, 38, 2), pe(22.8, 2362))!;
  assert.equal(dear.head, 'About 3 times the market’s price for a rupee of profit');
  assert.match(dear.text, /38 companies here, and of 2,362 in the whole market\. 2 more have no P\/E/);
  assert.equal(priceWords(pe(27.7), pe(22.8))!.head, 'Dearer than the market');
  assert.match(priceWords(pe(19), pe(22.8))!.text, /isn’t a bargain/);
  assert.equal(priceWords(pe(21.3), pe(22.8))!.head, 'Priced about like the market');
  assert.equal(priceWords(pe(null, 3), pe(22.8)), null);
  assert.equal(priceWords(pe(20), pe(null)), null);
});

test('counts read as words', () => {
  assert.equal(countWords(24, 21), '24 companies, 21 of them small');
  assert.equal(countWords(12, 12), '12 companies, all small');
  assert.equal(countWords(1, 0), '1 company');
});
