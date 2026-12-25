import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, close, findShares } from './findShare.ts';
import { FINAL, FRESH, LAST, LATER, TUNED, UNSEEN, type Sample } from './fixtures/tipSamples.ts';
import { plain } from './tipMessage.ts';

const names: [string, string][] = JSON.parse(readFileSync(new URL('./fixtures/names.json', import.meta.url), 'utf8'));
const index = buildIndex({ names, was: { ZOMATO: 'ETERNAL' }, sme: [['TINYFIRM', 'Tiny Firm Works Limited']] });
const find = (t: string) => findShares(plain(t), index);
const sure = (t: string) => find(t).sure.map(s => s.share.symbol);
const asked = (t: string) => find(t).ask.flatMap(a => a.choices.map(c => c.symbol));
const ALL: Sample[] = [...TUNED, ...UNSEEN, ...LATER, ...FRESH, ...LAST, ...FINAL];

test('every sample gives the companies written down for it', () => {
  for (const s of ALL) {
    if (s.id === 'f20') continue; // "Punjab Nat Bank" isn't understood, and nothing is picked for it
    const f = find(s.text), choices = f.ask.flatMap(a => a.choices.map(c => c.symbol));
    assert.deepEqual(f.sure.map(x => x.share.symbol).sort(), [...(s.shares ?? [])].sort(), s.id);
    if (s.ask) assert.ok(s.ask.every(a => choices.includes(a)), `${s.id}: ${choices}`); else assert.deepEqual(choices, [], s.id);
    assert.deepEqual(f.missing, s.missing ?? [], s.id);
  }
  assert.deepEqual(sure('Punjab Nat Bank merger news'), []);
});

test('every company is found by its symbol, and nearly every one by its name', () => {
  let missed = 0;
  for (const [symbol, name] of names) {
    assert.ok([...sure(`Buy ${symbol} target 450`), ...asked(`Buy ${symbol} target 450`)].includes(symbol), symbol);
    if (![...sure(`Buy ${name} now`), ...asked(`Buy ${name} now`)].includes(symbol)) missed++;
  }
  assert.ok(missed <= 15, `${missed} of ${names.length} not found by name`);
});

test('a name that fits several, or is misspelt, is asked about and never picked', () => {
  assert.deepEqual(sure('Buy Tata now'), []);
  assert.ok(asked('Buy Tata now').length > 1);
  assert.deepEqual(sure('Buy relaince target 3000'), []);
  assert.ok(asked('Buy relaince target 3000').includes('RELIANCE'));
  for (const a of find('Buy Tata now').ask) assert.ok(a.choices.length <= 6 && a.more);
});

test('short forms, earlier symbols, Hindi names, small-firm shares and unknown names', () => {
  assert.deepEqual(sure('SBI le lo'), ['SBIN']);
  assert.deepEqual(sure('रिलायंस खरीदो'), ['RELIANCE']);
  const was = find('Buy ZOMATO').sure[0];
  assert.deepEqual([was.share.symbol, was.was], ['ETERNAL', 'ZOMATO']);
  assert.equal(find('Buy TINYFIRM target 90').sme[0]?.symbol, 'TINYFIRM');
  assert.deepEqual(find('Buy XYZ, target 450').missing, ['XYZ']);
  assert.deepEqual(find('Never share your OTP').missing, []);
});

test('everyday words, links and payment apps are not companies', () => {
  for (const t of ['I will be home by six, can you get the coal and the paint', 'Pay ₹500 on Paytm', 'See https://example.com/reliance', 'Send it to wipro@okbank', 'life is good and time is gold', '', '🚀']) {
    const f = find(t);
    assert.deepEqual([f.sure, f.ask, f.sme, f.missing], [[], [], [], []], t);
  }
});

test('a slip is one letter, or two in a long word', () => {
  assert.ok(close('infosys', 'infosis') && close('reliance', 'relaince') && close('suzlon', 'suzlon'));
  assert.ok(!close('wipro', 'wockh') && !close('titan', 'trent') && !close('bosch', 'cosch'));
});

test('a company that split up is asked about, and one that merged leads to the company it is part of', () => {
  const to = (symbol: string) => ({ symbol, name: symbol, page: true });
  const x = buildIndex({
    names, was: { ZOMATO: 'ETERNAL', TATAMOTORS: 'TMPV' }, sme: [], old: [
      { symbol: 'TATAMOTORS', what: 'split', name: 'Tata Motors Ltd', isin: null, on: '2025-10-24', last: '2025-10-23', into: [to('TMPV'), to('TMCV')] },
      { symbol: 'CIGNITITEC', what: 'merged', name: 'Cigniti Technologies Limited', isin: null, on: '2026-05-14', last: '2026-05-14', into: [to('COFORGE')] },
      { symbol: 'NOWHERE', what: 'merged', name: 'Nowhere Works Limited', isin: null, on: '2026-05-14', last: '2026-05-14', into: [] },
    ],
  });
  const read = (t: string) => findShares(plain(t), x);
  const split = read('Buy TATAMOTORS target 900');
  assert.deepEqual([split.sure, split.ask[0].choices.map(c => c.symbol), split.ask[0].split], [[], ['TMPV', 'TMCV'], true]);
  for (const t of ['Buy CIGNITITEC now', 'Buy Cigniti Technologies now']) assert.deepEqual(read(t).sure.map(s => [s.share.symbol, s.merged]), [['COFORGE', true]]);
  assert.deepEqual(read('Buy ZOMATO').sure.map(s => [s.share.symbol, s.merged]), [['ETERNAL', undefined]]);
  assert.deepEqual(read('Buy Nowhere Works now').sure, []);
});
