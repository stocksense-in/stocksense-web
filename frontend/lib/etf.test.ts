// node --test lib/etf.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alikeSaid, apart, atRisk, bought, easeOf, type Etf, type EtfDetail, etfDescription, etfFacts, etfParts, etfReply, etfTitle, farFrom, followWords, fundsAlike, gapLevel, gapSaid, gapWords, matching, notAlike, pastSaid, sellSaid, SHELVES, shelfOf, strayed,
} from './etf.ts';
import { etfFromPath, etfHref } from './links.ts';

/** MONQ50 as it was on 30 December 2026, rounded. */
const FAR: EtfDetail = {
  symbol: 'MONQ50', was: [], isin: 'INF1', code: 1, name: 'Motilal Oswal Nasdaq Q 50 ETF', amc: 'Motilal Oswal Mutual Fund', kind: 'foreign', group: null, follows: 'Nasdaq Q50', pays_out: false, launched: '2021-12-23', listed: null,
  price: 172.31, price_date: '2026-12-31', split: null, nav: 100, nav_date: '2026-12-30',
  gap: { pct: 72.31, date: '2026-12-30', price: 172.31, nav: 100, year: { days: 63, from: '2026-01-02', typical: 31.2, middle: 31.2, wide: 60, low: -0.4, low_date: '2026-01-09', high: 235.45, high_date: '2026-09-18' } },
  traded: { typical: 38_549_897, sessions: 60, none: 0, quiet: 0, last_day: '2026-12-31' }, returns: { y1: 33.3, y3: 20, y5: null, since: { pct: 90, from: '2021-12-31' } }, price_1y: 101.93,
  fall: { pct: -33.2, peak: '2022-01-07', trough: '2022-10-14', recovered: null }, year: { weeks: 200, lost: 40, worst: { pct: -30.1, from: '2021-12-31', to: '2022-12-30' }, best: { pct: 45, from: '2022-12-30', to: '2023-12-29' } },
  alike: null, source: 'NSE and AMFI', as_of: '2026-12-31', navs: [], gaps: [], same: [],
};
const near = (pct: number): EtfDetail => ({ ...FAR, kind: 'shares', group: 'broad', follows: 'Nifty 50', gap: { ...FAR.gap!, pct, price: 100 + pct } });

test('a large gap is a warning with its number, and what it can cost', () => {
  const s = gapSaid(FAR)!;
  assert.equal(s.title, 'Buyers paid 72% more than it holds');
  assert.match(s.text[0], /On 30 Dec 2026 it closed at ₹172\.31, and what one unit holds was worth ₹100\.00\. At that price, ₹1,000 bought ₹580 of shares/);
  assert.match(s.text[1], /would have lost 42%/);
  assert.equal(s.text.length, 3); // why foreign ones do this
  assert.equal(gapSaid(near(6))!.text.length, 2);
  assert.ok(Math.abs(bought(72.31) * 1.7231 - 1000) < 1 && Math.abs((1 - atRisk(72.31) / 100) * 172.31 - 100) < 0.01);
});

test('a small gap is said calmly, and one below the value from the seller’s side', () => {
  assert.equal(gapSaid(near(-0.08))!.title, 'Its price is close to what it holds');
  assert.match(gapSaid(near(-0.08))!.text[0], /0\.08% below/);
  assert.match(gapSaid(near(0))!.text[0], /were the same/);
  assert.match(gapSaid(near(-3))!.title, /sold for 3% less/);
  assert.equal(gapSaid({ gap: null, kind: 'gold' }), null);
});

test('the level follows the number as it is shown', () => {
  assert.deepEqual([1.94, 1.96, -2, 4.94, 4.96, -72].map(gapLevel), ['near', 'note', 'note', 'note', 'warn', 'warn']);
  assert.deepEqual([72.31, 2.92, -0.08, 0.004, -0.0049].map(gapWords), ['72% above', '2.9% above', '0.08% below', 'the same', 'the same']);
});

test('the year’s gaps, with both ends and the days they fell on', () => {
  assert.equal(strayed(FAR.gap!), 'On the 63 days we can compare since 2 Jan 2026, the gap was usually about 31%. It went from 0.4% below (9 Jan 2026) to 235% above (18 Sept 2026). On 60 of those days it was 2% or more.'.replace('Sept', new Date('2026-09-18').toLocaleDateString('en-IN', { month: 'short' })));
  assert.match(strayed({ ...FAR.gap!, year: { ...FAR.gap!.year, low: 0.1, wide: 0 } }), /never below.*never reached 2%/);
  assert.match(strayed({ ...FAR.gap!, year: { ...FAR.gap!.year, low: 0, high: 0, wide: 0 } }), /^On each of the 63 days .* the two were the same/);
  assert.match(strayed({ ...FAR.gap!, year: { ...FAR.gap!.year, days: 1 } }), /only 1 day so far/);
});

test('selling: the amount, and the days nobody traded', () => {
  assert.deepEqual([easeOf(2e9, 0), easeOf(5e6, 0), easeOf(5e5, 0), easeOf(2e7, 9)], ['easy', 'little', 'hard', 'hard']);
  const s = sellSaid({ typical: 90_000, sessions: 60, none: 3, quiet: 35, last_day: '2026-12-31' });
  assert.match(s.title, /hard to sell/);
  assert.match(s.text.join(' '), /₹90,000 of it changed hands.*₹9,000.*On 35 of the last 60 trading days less than ₹1 lakh was traded, and on 3 of them there wasn’t one trade/);
  assert.match(sellSaid({ typical: 0, sessions: 60, none: 40, quiet: 60, last_day: '' }).text[0], /nobody traded/);
});

test('the past says how bad it was, and an ETF that pays out has no return', () => {
  const t = pastSaid(FAR).join(' ');
  assert.match(t, /At worst it fell 33%, from 7 Jan 2022 to 14 Oct 2022. It hasn’t been back at that high since/);
  assert.match(t, /20 in 100 ended lower.*lost 30\.1%.*gained 45%/);
  assert.match(t, /hasn’t been through one like that/);
  assert.match(pastSaid({ ...FAR, pays_out: true, returns: null })[0], /pays out what it earns/);
  assert.match(apart(FAR)!, /gained 33\.3%, and its market price gained 101\.9%.*widening/);
  assert.equal(apart({ ...FAR, price_1y: 34 }), null);
});

test('others on the same index: a range and no winner', () => {
  const y1 = { own: -2.36, count: 21, low: -2.45, middle: -2.37, high: -2.13, from: '2025-12-30', to: '2026-12-30' };
  const t = alikeSaid({ alike: { y1 }, follows: 'Nifty 50', kind: 'shares' })!;
  assert.match(t, /^21 ETFs that follow the Nifty 50 index.*from −2\.45% to −2\.13%.*This one did −2\.36%.*hardly differ/);
  assert.match(alikeSaid({ alike: { y1: { ...y1, high: 1 } }, follows: 'Gold', kind: 'gold' })!, /the price of gold.*what each costs/);
  assert.equal(alikeSaid({ alike: null, follows: null, kind: 'shares' }), null);
  assert.match(notAlike({ returns: null, pays_out: false }), /for this one/);
  assert.match(notAlike({ returns: { y1: 2, y3: null, y5: null, since: { pct: 2, from: '2025-01-01' } }, pays_out: false }), /Too few of them/);
});

const row = (symbol: string, name: string, more: Partial<Etf> = {}): Etf => ({ symbol, name, amc: 'A Mutual Fund', kind: 'shares', group: 'broad', follows: 'Nifty 50', pays_out: false, price: 1, price_date: '', gap: null, traded: 1, quiet: 0, sessions: 60, return_1y: null, return_3y: null, fall: null, ...more });
test('the list is searched by symbol, name, index and house', () => {
  const list = [row('NIFTYBEES', 'Nippon India ETF Nifty 50 BeES'), row('GOLDBEES', 'Nippon India ETF Gold BeES', { kind: 'gold', group: null, follows: 'Gold', gap: { pct: -6, date: '', typical: 0 } }), row('MON100', 'Motilal Oswal Nasdaq 100 ETF', { kind: 'foreign', gap: { pct: 10, date: '', typical: 9 } })];
  const q = (s: string) => matching(list, s).map(e => e.symbol).join();
  assert.deepEqual([q('nifty bees'), q('goldbees'), q('gold etf'), q('nasdaq'), q('  '), q('etf'), q('infosys')], ['NIFTYBEES', 'GOLDBEES', 'GOLDBEES', 'MON100', 'NIFTYBEES,GOLDBEES,MON100', 'NIFTYBEES,GOLDBEES,MON100', '']);
  assert.deepEqual(farFrom(list).map(e => e.symbol), ['MON100', 'GOLDBEES']);
  assert.deepEqual(list.map(shelfOf), ['broad', 'gold', 'foreign']);
});

test('no words here call an ETF good or tell anybody to buy it', () => {
  const all = [...SHELVES.map(s => s.note), ...SHELVES.map(s => followWords({ kind: ['gold', 'silver', 'bonds', 'cash', 'foreign'].includes(s.id) ? s.id as 'gold' : 'shares', group: s.id as 'broad', follows: 'X' })), ...[FAR, near(3), near(0), near(-4)].flatMap(e => [...gapSaid(e)!.text, ...etfFacts(e).map(f => f.text + f.short), ...etfParts(e).flatMap(p => p.text), etfTitle(e), etfDescription(e)])];
  for (const t of all) assert.doesNotMatch(t, /\bbest (?:etf|fund|choice)|recommend|top pick|should buy|buy this|undefined|null|NaN/i, t);
});

test('what the server draws holds no price and no value of a unit', () => {
  const t = JSON.stringify([etfParts(FAR), etfTitle(FAR), etfDescription(FAR)]);
  assert.doesNotMatch(t, /₹|\d%|172|2026/);
});

test('links', () => {
  assert.equal(etfHref('NIFTYBEES'), '/etfs/NIFTYBEES');
  assert.deepEqual(['/etfs/NIFTYBEES', '/etfs/niftybees', '/etfs', '/etfs/a b'].map(etfFromPath), ['NIFTYBEES', 'NIFTYBEES', null, null]);
  assert.equal(fundsAlike('Nifty 50')!.query, 'category=Index+Fund+%28Equity%29&tracks=NIFTY+50');
  assert.equal(fundsAlike('Gold')!.label, 'Gold funds');
  assert.equal(fundsAlike('Nifty Bank'), null);
});

test('the answer to a group gives the gap only when it is wide', () => {
  assert.match(etfReply(FAR).gap!, /^On .* its price was \d+% above what it holds\.$/);
  assert.equal(etfReply({ gap: { ...FAR.gap!, pct: 0.3 } }).gap, null);
  assert.equal(etfReply({ gap: null }).gap, null);
});
