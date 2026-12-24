// node --test lib/extraWatch.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { leftOutLine, listHref, watched, watchLine, watchWords, type ListId, type Watch } from './extraWatch.ts';

const w = (o: Partial<Watch>): Watch => ({ as_of: '2026-12-24', level: 'caution', notices_read: true, lists: [], series: 'EQ', delivery_only: false, band: null, trading: null, notice: null, ...o });
const on = (list: ListId, stage: number, o: Partial<Watch> = {}) => watchWords(w({ lists: [{ list, stage, since: '2026-10-05', at_least: false }], ...o }))!;
const has = (x: { means: string[] }, re: RegExp) => x.means.some(m => re.test(m));

test('nothing is said for a share on no list, or when we don’t know', () => {
  assert.equal(watchWords(w({ level: 'none' })), null);
  assert.equal(watchWords(null), null);
  assert.equal(watched(undefined), false);
  assert.equal(watched(w({ level: 'none' })), false);
  assert.equal(watched(w({})), true);
});

test('not knowing is never shown as being on no list', () => {
  assert.equal(watchLine(null).kind, 'unknown');
  assert.doesNotMatch(watchLine(null).text, /On none/);
  assert.equal(watchLine(w({ level: 'none' })).text, 'On none of NSE’s extra-watch lists, by its file of 24 December 2026');
  assert.equal(watchLine(w({ lists: [{ list: 'esm', stage: 1, since: '2026-10-05', at_least: false }] })).kind, 'on');
  assert.match(leftOutLine(null, 0), /couldn’t load/);
});

test('each stage says what NSE publishes for it', () => {
  const esm = on('esm', 1, { band: 5, delivery_only: true, series: 'BE' });
  assert.ok(has(esm, /can’t sell it on the day you buy/) && has(esm, /at most 5%/) && has(esm, /whole price/));
  assert.ok(has(on('esm', 2), /at most 2%/) && has(on('esm', 2), /short auctions/));
  assert.ok(has(on('asm_long', 1), /whole price/) && !has(on('asm_long', 1), /can’t sell it on the day/) && !has(on('asm_long', 1), /in a day\. At/));
  assert.ok(has(on('asm_long', 4), /can’t sell it on the day/));
  assert.ok(has(on('asm_short', 1), /half the price/) && has(on('asm_short', 2), /whole price/));
  assert.ok(has(on('gsm', 2), /half of it again/) && has(on('gsm', 3), /same amount again/) && has(on('gsm', 3), /one day a week/));
  assert.ok(has(on('gsm', 4), /doesn’t let its price rise/));
  assert.ok(has(on('ibc', 0), /at most 5%/) && !has(on('ibc', 0), /deposit/) && has(on('ibc', 1), /deposit/) && has(on('ibc', 2), /one day a week/));
  assert.deepEqual(on('gsm', 0).means, ['NSE hasn’t added limits on trading it at this stage. It can add them later, at short notice.']);
});

test('NSE’s daily figure for the price band wins over the stage’s usual one', () => {
  assert.ok(has(on('esm', 1, { band: 2 }), /at most 2%/));
  assert.ok(!has(on('asm_long', 1, { band: 20 }), /at most/), 'a wide band is nothing unusual');
});

test('NSE’s name comes with the stage and since when', () => {
  assert.deepEqual(on('esm', 1).names, ['Enhanced Surveillance Measure (ESM), now at stage 1, on the list since 5 October 2026']);
  assert.match(watchWords(w({ lists: [{ list: 'gsm', stage: 0, since: '2026-04-01', at_least: true }] }))!.names[0], /since 1 April 2026 or earlier/);
});

test('suspended, weekly and announced suspensions come first', () => {
  const s = watchWords(w({ level: 'stop', trading: 'suspended', series: 'BZ', delivery_only: true }))!;
  assert.equal(s.tag, 'Suspended');
  assert.equal(s.means.length, 1, 'no rules for trading when there is none');
  const weekly = watchWords(w({ level: 'stop', trading: 'weekly', series: 'BZ', delivery_only: true }))!;
  assert.match(weekly.short, /one day a week/);
  const ahead = watchWords(w({ notice: { kind: 'suspension', effective: '2027-01-12', comply_by: '2027-01-07', link: 'x' } }))!;
  assert.equal(ahead.tag, 'To be suspended');
  assert.match(ahead.short, /from 12 January 2027, unless the company puts things right by 7 January 2027/);
});

test('delivery only without a list, and a move there that is announced', () => {
  const be = watchWords(w({ series: 'BE', delivery_only: true, band: 5 }))!;
  assert.equal(be.tag, 'Delivery only');
  assert.match(be.why[0], /doesn’t say why/);
  const z = watchWords(w({ notice: { kind: 'z', effective: '2027-01-01', comply_by: '2026-12-29', link: 'x' } }))!;
  assert.equal(z.tag, 'Notice from NSE');
  assert.match(z.short, /delivery only, in its Z category, from 1 January 2027, unless the company sends in what is missing by 29 December 2026/);
});

test('the note on lists that suggest companies', () => {
  assert.equal(leftOutLine('2026-12-24', 1), '1 more company passes but is left out: NSE has it under extra watch, by its file of 24 December 2026.');
  assert.match(leftOutLine('2026-12-24', 3), /^3 more companies pass but are left out/);
  assert.match(leftOutLine('2026-12-24', 0), /^None/);
});

test('the link goes to NSE’s page for that list', () => {
  assert.match(listHref(w({ lists: [{ list: 'esm', stage: 1, since: '2026-10-05', at_least: false }] })), /enhanced/);
  assert.match(listHref(w({ series: 'BE' })), /legend-of-series/);
});

test('no word blames the company or tells anyone what to do', () => {
  const every: string[] = [];
  for (const [list, stages] of Object.entries({ gsm: [0, 1, 2, 3, 4, 6], asm_long: [1, 2, 3, 4], asm_short: [1, 2], esm: [1, 2], ibc: [0, 1, 2], ica: [1, 2] })) {
    for (const stage of stages) for (const trading of [null, 'weekly', 'suspended'] as const) {
      const x = on(list as ListId, stage, { trading, band: 5 });
      every.push(x.tag, x.head, x.short, ...x.why, ...x.means, ...x.names);
    }
  }
  every.push(...watchWords(w({ series: 'BZ', delivery_only: true }))!.why, ...[0, 1, 5].map(n => leftOutLine('2026-12-24', n)));
  for (const t of every) {
    assert.doesNotMatch(t, /\b(fraud|scam|cheat|manipulat|guilty|illegal|avoid|recommend|best|don’t buy|should)\b/i, t);
    assert.doesNotMatch(t, /undefined|NaN|null/, t);
  }
});
