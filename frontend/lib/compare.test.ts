// node --test lib/compare.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { StockOut } from './api';
import { compareHref, difference, doubtful, growthOf, judge, parseCompare, sameDates, shortName, sideOf, suggest, type Side } from './compare.ts';

const side = (o: Partial<Side>): Side => ({
  symbol: 'A', name: 'A', sector: 'it', sectorLabel: 'IT Services', lender: false, marketCap: 200_000, profit: { year: 2026, value: 1000 },
  growth: { pct: 10, from: 2023, to: 2026 }, margin: 15, roe: 20, de: 0.1, pe: 20, pledged: 0, odd: [], ...o,
});
const infy = side({ symbol: 'INFY', name: 'Infosys', marketCap: 445_127, margin: 16.2, roe: 30, pe: 14.6 });
const tcs = side({ symbol: 'TCS', name: 'TCS', marketCap: 954_741, margin: 18.2, roe: 45.6, de: 0.12, pe: 17.8 });
const bank = side({ symbol: 'HDFCBANK', name: 'HDFC Bank', sector: 'bank', sectorLabel: 'Banking', lender: true, marketCap: 1_352_905, margin: 26.5, roe: 11, de: null, pe: 19 });
const steel = side({ symbol: 'TATASTEEL', name: 'Tata Steel', sector: 'materials', sectorLabel: 'Metals & Materials', margin: 4.7, roe: 11.7, de: 0.97, pe: 17 });
const at = (q: string) => parseCompare(new URLSearchParams(q));

test('the address: up to three real symbols, the rest named', () => {
  assert.deepEqual(at('s=infy,TCS'), { symbols: ['INFY', 'TCS'], bad: [], extra: [] });
  assert.deepEqual(at('s=INFY,infy,,%20TCS%20'), { symbols: ['INFY', 'TCS'], bad: [], extra: [] });
  assert.deepEqual(at('s=A,B,C,D'), { symbols: ['A', 'B', 'C'], bad: [], extra: ['D'] });
  assert.deepEqual(at('s=INFY,<script>'), { symbols: ['INFY'], bad: ['<SCRIPT>'], extra: [] });
  assert.deepEqual(parseCompare(null), { symbols: [], bad: [], extra: [] });
  assert.equal(compareHref(['m&m', 'TCS']), '/compare?s=M%26M,TCS');
  assert.deepEqual(at(compareHref(['M&M', 'TCS']).split('?')[1]).symbols, ['M&M', 'TCS']);
  assert.equal(compareHref([]), '/compare');
});

test('short names for sentences', () => {
  assert.equal(shortName('Infosys Limited', 'INFY'), 'Infosys');
  assert.equal(shortName('Jaro Institute of Technology Management and Research Limited', 'JARO'), 'JARO');
  assert.equal(shortName(null, 'X'), 'X');
});

test('growth is the score’s own figure, with its years where the filed results show the same', () => {
  const y = (fiscal_year: number, revenue: number | null) => ({ fiscal_year, revenue, net_profit: 1, margin_pct: null });
  const g = growthOf({ years: [y(2026, 133.1), y(2023, 100), y(2025, 120)] }, 10.02);
  assert.equal(g?.pct, 10.02);
  assert.deepEqual([g?.from, g?.to], [2023, 2026]);
  assert.deepEqual(growthOf({ years: [y(2022, 100), y(2026, 120)] }, 3), { pct: 3, from: null, to: null });
  assert.deepEqual(growthOf({ years: [y(2023, 100), y(2026, 133.1)] }, 3), { pct: 3, from: null, to: null });
  assert.equal(growthOf({ years: [y(2023, 100), y(2026, 133.1)] }, null), null);
});

test('equal figures need no remark', () => {
  assert.deepEqual(judge('pledged', [side({ pledged: 0 }), side({ pledged: 0 })]), { ahead: null, word: '', note: null });
});

test('ahead only when the gap is real', () => {
  assert.deepEqual(judge('roe', [infy, tcs]), { ahead: 1, word: 'Earns more', note: null });
  assert.deepEqual(judge('pe', [infy, tcs]), { ahead: 0, word: 'Costs less', note: null });
  assert.equal(judge('de', [infy, tcs]).note, 'About the same.');
  assert.equal(judge('growth', [side({ growth: { pct: -5, from: 2023, to: 2026 } }), side({ growth: { pct: -1, from: 2023, to: 2026 } })]).word, 'Shrinking less');
  const three = judge('roe', [side({ name: 'A', roe: 30 }), side({ name: 'B', roe: 29 }), side({ name: 'C', roe: 5 })]);
  assert.deepEqual([three.ahead, three.note], [null, 'A and B are about the same.']);
});

test('a bank and a factory are never ranked on debt, margin, price, return or growth', () => {
  for (const id of ['de', 'margin', 'pe', 'roe', 'growth'] as const) {
    const v = judge(id, [bank, steel]);
    assert.equal(v.ahead, null, id);
    assert.match(v.note ?? '', /^Not compared/, id);
  }
  // Two banks: everything but debt.
  assert.equal(judge('de', [bank, side({ ...bank, roe: 18 })]).ahead, null);
  assert.equal(judge('roe', [bank, side({ ...bank, roe: 18 })]).ahead, 1);
});

test('different sectors: only what means the same everywhere', () => {
  assert.equal(judge('margin', [infy, steel]).ahead, null);
  assert.equal(judge('pe', [infy, steel]).ahead, null);
  assert.equal(judge('roe', [infy, steel]).ahead, 0);
  assert.equal(judge('pledged', [side({ pledged: 40 }), bank]).ahead, 1);
  assert.equal(judge('margin', [side({ sector: 'general' }), side({ sector: 'general', margin: 40 })]).ahead, null);
});

test('missing is missing, never behind', () => {
  assert.deepEqual(judge('roe', [infy, side({ roe: null })]), { ahead: null, word: '', note: 'Nothing to compare it with.' });
  assert.equal(judge('roe', [side({ roe: null }), side({ roe: null })]).note, null);
  assert.equal(judge('roe', [infy, tcs, side({ roe: null })]).ahead, 1);
});

test('unusual figures and different years are not held up as ahead', () => {
  assert.match(judge('roe', [infy, side({ name: 'Odd', roe: 90, odd: ['roe'] })]).note ?? '', /Odd has an unusual figure/);
  assert.match(judge('growth', [infy, side({ growth: { pct: 30, from: null, to: null } })]).note ?? '', /different years/);
});

test('sideOf marks odd figures, drops a lender’s debt and a meaningless P/E', () => {
  const stock = { symbol: 'X', name: 'X Limited', sector: 'it', sector_label: 'IT Services', market_cap: 10, margin: 70, roe: 80, de: 2, pe: 4, cagr: 120, promoter: 50 };
  const score = { breakdown: [{ metric: 'pe', verdict: 'strong', peers: { median: 20 } }] } as unknown as Parameters<typeof sideOf>[0]['score'];
  const base = { stock, score, fin: null, holders: null, oddFrom: { roe: 60, cagr: 100, margin: 60 } };
  assert.deepEqual(sideOf({ ...base, lender: false }).odd, ['roe', 'growth', 'margin', 'pe']);
  const lender = sideOf({ ...base, lender: true, stock: { ...stock, pe: -3 } });
  const quarters = (promoter_pct: number) => ({ pledge: null, quarters: [{ quarter_end: '2026-09-30', promoter_pct, promoter_pledged_pct: 0 }] }) as unknown as Parameters<typeof sideOf>[0]['holders'];
  assert.equal(sideOf({ ...base, lender: false, holders: quarters(40) }).pledged, 0);
  assert.equal(sideOf({ ...base, lender: false, holders: quarters(0) }).pledged, null); // nobody to pledge
  assert.deepEqual([lender.de, lender.pe, lender.odd.includes('margin')], [null, null, false]);
});

test('the difference is a trade-off, in at most two sentences', () => {
  const [only, ...rest] = difference([infy, tcs]);
  assert.equal(rest.length, 0);
  assert.equal(only, 'TCS earns more on its owners’ money (45.6% a year, against 30%), while Infosys costs less for what it earns (14.6 times a year’s profit, against 17.8).');
});

test('a bank beside a factory: says why they can’t be weighed', () => {
  const said = difference([bank, steel]);
  assert.match(said[0], /^HDFC Bank is a financial company and Tata Steel isn’t, so/);
  assert.match(said[1], /about 7 times the size/);
});

test('a tiny company beside a giant: the size, and what it asks of you', () => {
  const said = difference([side({ name: 'Tiny', marketCap: 25 }), tcs]);
  assert.match(said[0], /^TCS is about 38,000 times the size of Tiny; the price of a company as small as Tiny usually swings harder/);
  const loss = difference([side({ name: 'Tiny', marketCap: 25, profit: { year: 2026, value: -4.2 } }), tcs]);
  assert.match(loss[0], /^Tiny lost ₹4\.2 crore in FY26, while TCS made a profit of ₹1,000 crore in FY26\.$/);
  assert.equal(loss.length, 2);
});

test('an old or impossible loss is not a headline', () => {
  const old = side({ name: 'Old', sector: 'energy', profit: { year: 2022, value: -40 } });
  const huge = side({ name: 'Huge', sector: 'energy', marketCap: 43, profit: { year: 2026, value: -18_236 } });
  assert.equal(doubtful(huge), true);
  assert.equal(doubtful(infy), false);
  for (const s of [old, huge]) assert.doesNotMatch(difference([s, infy]).join(' '), /lost/);
});

test('little between them, or too little known', () => {
  assert.match(difference([side({ name: 'A' }), side({ name: 'B' })])[0], /little between them/);
  const blank = { margin: null, roe: null, growth: null, de: null, pe: null, profit: null, marketCap: null, pledged: null };
  assert.match(difference([side(blank), side(blank)])[0], /Too few/);
  assert.deepEqual(difference([infy]), []);
});

test('no sentence ranks a company or tells anyone to buy', () => {
  for (const set of [[infy, tcs], [bank, steel], [infy, steel], [infy, tcs, side({ name: 'C', roe: 2, margin: 1 })]]) {
    assert.doesNotMatch(difference(set).join(' '), /\b(best|better|winner|recommend|buy|top|worse)\b/i);
  }
});

test('prices share their days and start at 100', () => {
  const day = (d: number) => 1_766_397_600 + d * 86_400;
  const a = { points: [0, 1, 2, 3].map(d => ({ t: day(d), close: 50 + d })) };
  const b = { points: [1, 3].map(d => ({ t: day(d) + 60, close: 10 * d })) };
  const s = sameDates([a, null, b]);
  assert.deepEqual(s.t, [day(1), day(3)]);
  assert.equal(s.values[1], null);
  assert.equal(s.values[0]![0], 100);
  assert.equal(s.values[2]![1].toFixed(0), '300');
  assert.equal(s.late, null);
  assert.equal(sameDates([a, { points: [30, 31].map(d => ({ t: day(d), close: 1 })) }]).late, 1);
  assert.deepEqual(sameDates([null, null]).t, []);
});

test('suggestions: the largest others in the sector', () => {
  const s = (symbol: string, market_cap: number | null) => ({ symbol, market_cap }) as StockOut;
  assert.deepEqual(suggest([s('A', 1), s('B', 9), s('C', null), s('D', 5)], ['B'], 2).map(x => x.symbol), ['D', 'A']);
});

test('a figure that a one-off gain lifts is never ahead', () => {
  const stock = { symbol: 'X', name: 'X Limited', sector: 'it', sector_label: 'IT Services', market_cap: 10, margin: 20, roe: 30, de: 0.1, pe: 12, cagr: 10, promoter: 50 };
  const of = (one_off_gain?: StockOut['one_off_gain']) => sideOf({ stock: { ...stock, one_off_gain }, score: { breakdown: [] }, fin: null, holders: null, lender: false, oddFrom: { roe: 60, cagr: 100, margin: 60 } });
  assert.deepEqual(of().odd, []);
  const x = of({ text: '', figures: { margin: { without: [4, 6], word: 'weak' }, pe: { without: null, word: null } } });
  assert.deepEqual(x.odd, ['margin', 'pe']);
  assert.match(judge('margin', [x, infy]).note!, /^Not compared: X has an unusual figure/);
});

test('losses that used up the owners’ money are said, and nobody is ahead on a figure that can’t exist', () => {
  const spent = side({ symbol: 'B', name: 'Setco', de: null, roe: null, usedUp: true });
  for (const id of ['de', 'roe'] as const) {
    const j = judge(id, [infy, spent]);
    assert.equal(j.ahead, null);
    assert.match(j.note ?? '', /At Setco, losses have used up the owners’ money/);
  }
  assert.match(difference([infy, spent]).join(' '), /At Setco, losses have used up the money/);
});
