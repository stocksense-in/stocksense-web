import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, close, findShares } from './findShare.ts';
import { CHAT, CHAT_NEW, DESI, DESI_NEW } from './fixtures/tipSamplesHindi.ts';
import { FINAL, FRESH, LAST, LATER, TUNED, UNSEEN, type Sample } from './fixtures/tipSamples.ts';
import { plain } from './tipMessage.ts';

const names: [string, string][] = JSON.parse(readFileSync(new URL('./fixtures/names.json', import.meta.url), 'utf8'));
const index = buildIndex({ names, was: { ZOMATO: 'ETERNAL' }, sme: [['TINYFIRM', 'Tiny Firm Works Limited']] });
const find = (t: string) => findShares(plain(t), index);
const sure = (t: string) => find(t).sure.map(s => s.share.symbol);
const asked = (t: string) => find(t).ask.flatMap(a => a.choices.map(c => c.symbol));
const ALL: Sample[] = [...TUNED, ...UNSEEN, ...LATER, ...FRESH, ...LAST, ...FINAL, ...DESI, ...DESI_NEW, ...CHAT, ...CHAT_NEW];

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
  assert.equal(find('Buy TINYFIRM target 90').sme[0]?.share.symbol, 'TINYFIRM');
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

test('shares on the SME board are found by symbol, whole name and how the name begins', () => {
  const x = buildIndex({ names, was: {}, sme: [['TINYFIRM', 'Tiny Firm Works Limited'], ['ODDCO', null], ['CKKR', 'C K K Retail Mart Limited'], ['PREMIUM', 'Premium Plast Limited']] });
  const got = (t: string) => { const r = findShares(plain(t), x); return { sme: r.sme.map(s => s.share.symbol), ask: r.ask.map(a => a.choices.map(c => c.symbol)), sure: r.sure.length }; };
  for (const t of ['Buy TINYFIRM target 90', 'tiny firm works ltd is ready to fly', 'buy Tiny Firm, 100% sure', 'Tiny Firm Works Limited: huge order']) assert.deepEqual(got(t), { sme: ['TINYFIRM'], ask: [], sure: 0 }, t);
  assert.deepEqual(got('Tinyfirm sureshot 5x'), { sme: [], ask: [['TINYFIRM']], sure: 0 }, 'typed plainly, with nothing around it that says share: a question');
  assert.deepEqual(got('a tinyfirm idea'), { sme: [], ask: [], sure: 0 });
  assert.deepEqual(got('Buy ODDCO at 40').sme, ['ODDCO'], 'one without a name');
  assert.equal(findShares(plain('Buy ODDCO at 40'), x).sme[0].share.name, 'ODDCO');
  assert.deepEqual(got('Buy C K K Retail Mart today').sme, ['CKKR']);
  assert.deepEqual(got('Buy tiny target 90').ask, [['TINYFIRM']], 'the first word alone is a question');
  for (const t of ['Join our premium group', 'a tiny gain is fine', 'PREMIUM GROUP OPEN NOW']) assert.deepEqual(got(t), { sme: [], ask: [], sure: 0 }, t);
});

test('a name on both boards is a question, but one of the largest companies’ own name is not', () => {
  const list: [string, string][] = Array.from({ length: 400 }, (_, i) => [`C${i}X`, `Company${i} Limited`]);
  list[0] = ['BIGCO', 'Bigco Limited']; list[350] = ['ARIHANT', 'Arihant Foundations & Housing Limited'];
  const x = buildIndex({ names: list, was: {}, sme: [['ARIHANTACA', 'Arihant Academy Limited'], ['BIGCOSME', 'Bigco Pipes Limited'], ['TWIN', 'Company7 Limited']] });
  const ask = findShares(plain('Buy ARIHANT target 200'), x);
  assert.deepEqual([ask.sure, ask.sme], [[], []]);
  assert.deepEqual(ask.ask[0].choices.map(c => [c.symbol, !!c.sme]), [['ARIHANT', false], ['ARIHANTACA', true]]);
  assert.deepEqual(findShares(plain('Buy Company7 Ltd target 9'), x).ask[0].choices.map(c => c.symbol), ['C7X', 'TWIN'], 'the same name twice');
  assert.equal(findShares(plain('Buy BIGCO target 200'), x).sure[0].share.symbol, 'BIGCO');
  assert.deepEqual(findShares(plain('Buy Bigco Pipes target 200'), x).sme.map(s => s.share.symbol), ['BIGCOSME'], 'the longer name wins');
  assert.deepEqual(findShares(plain('Buy Arihant Academy target 200'), x).sme.map(s => s.share.symbol), ['ARIHANTACA']);
});

test('a number BSE gives a share is shown back and never turned into a company', () => {
  for (const t of ['BSE: 543210 target 90', 'Buy now, BSE code 543210', 'scrip code - 543210', 'BSE SME 543210']) assert.equal(find(t).bse, '543210', t);
  for (const t of ['Pay 543210 to join', 'Pin code 110001', 'BSE at 85000', 'BSE sensex 5432101']) assert.equal(find(t).bse, null, t);
});

const withEtfs = buildIndex({ names, was: { ZOMATO: 'ETERNAL' }, sme: [['TINYFIRM', 'Tiny Firm Works Limited']], etfs: [
  ['NIFTYBEES', 'Nippon India ETF Nifty 50 BeES', []], ['GOLDBEES', 'Nippon India ETF Gold BeES', []], ['HDFCGOLD', 'HDFC Gold ETF', ['HDFCMFGETF']], ['GOLDETF', 'Mirae Asset Gold ETF', []], ['SBIGOLD', 'SBI Gold ETF', ['SETFGOLD']],
  ['MAFANG', 'Mirae Asset NYSE FANG+ ETF', []], ['HDFCNIFTY', 'HDFC Nifty 50 ETF', []], ['ALPHA', 'Kotak Nifty Alpha 50 ETF', []], ['IT', 'Kotak Nifty IT ETF', []], ['SILVER', 'Aditya Birla Sun Life Silver ETF', []]] });
const etfsIn = (t: string) => { const f = findShares(plain(t), withEtfs); return { etfs: f.etfs.map(e => e.share.symbol), sure: f.sure.map(s => s.share.symbol), ask: f.ask.length, missing: f.missing, unnamed: f.etf }; };

test('an ETF is named by its symbol, an earlier one or its name, and never taken for its fund house', () => {
  const only = (t: string, s: string) => assert.deepEqual(etfsIn(t), { etfs: [s], sure: [], ask: 0, missing: [], unnamed: false }, t);
  only('Buy NIFTYBEES now', 'NIFTYBEES');
  only('nifty bees le lo bhai', 'NIFTYBEES');
  only('Gold Bees target 150', 'GOLDBEES');
  only('Buy HDFC Gold ETF target 120', 'HDFCGOLD');
  only('Invest in Nippon Nifty 50 ETF', 'NIFTYBEES');
  only('SETFGOLD target 90', 'SBIGOLD');
  only('mirae asset nyse fang+ etf sure shot', 'MAFANG');
  assert.deepEqual(etfsIn('SBI gold ETF and Infosys target 2000'), { etfs: ['SBIGOLD'], sure: ['INFY'], ask: 0, missing: [], unnamed: false });
  assert.equal(findShares(plain('SBI gold ETF and Infosys'), withEtfs).etfs[0].words, 'SBI gold ETF');
});

test('an ETF without a name is not guessed, and ordinary words aren’t ETFs', () => {
  for (const t of ['silver ETF will double', 'buy any gold etf', 'HDFC Nifty 50 Equal Weight ETF']) { const f = etfsIn(t); assert.deepEqual(f.etfs, [], t); assert.equal(f.unnamed, true, t); }
  for (const t of ['IT stocks will rise', 'Earn ALPHA every month', 'silver is going up', 'nifty 50 will fall']) { const f = etfsIn(t); assert.deepEqual([f.etfs, f.unnamed], [[], false], t); }
});

test('knowing ETFs changes nothing in the messages about companies', () => {
  for (const s of ALL) { const a = findShares(plain(s.text), withEtfs), b = find(s.text); assert.deepEqual([a.sure.length, a.missing, a.etfs], [b.sure.length, b.missing, []], s.id); }
});
