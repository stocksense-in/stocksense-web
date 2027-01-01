// node --test lib/profile.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  amountGiven, type Candidate, carefulPe, checks, confirmed, defaultProfile, fits, fromRisk, misses, notes, notesByAnswer, parse, passedOver, pick as pickFrom, type PickOptions, type Profile, queries, reasons, removal,
  RISK_ANSWERS, RISKS, sizing, spreadSentence, watchLeftOut,
} from './profile.ts';
import { groupOf } from './groups.ts';

const pick = (rows: Candidate[], p: Profile, limit = 12, o: Partial<PickOptions> = {}) => pickFrom(rows, p, limit, { groupOf, ...o });

const profile = (over: Partial<Profile> = {}): Profile => ({ ...defaultProfile(), ...over });
const stock = (symbol: string, over: Partial<Candidate> = {}): Candidate => ({
  symbol, name: symbol, sector: 'it', sector_label: 'IT Services', market_cap: 200_000, price: 1000,
  pe: 25, roe: 20, de: 0.1, margin: 18, promoter: 55, cagr: 12, score: 70, ...over,
});

test('an amount nobody gave is told apart from one they did', () => {
  const p = parse(JSON.stringify(fromRisk('aggressive', '5y')))!;
  assert.deepEqual([p.risk, p.horizon, amountGiven(p)], ['aggressive', '5y', false]);
  assert.ok(amountGiven({ ...p, capital: 40_000 })); // changed by a page that doesn't know the mark
  assert.ok(amountGiven(confirmed(p)));
  assert.deepEqual(parse(JSON.stringify(confirmed(p))), confirmed(p));
  assert.ok(amountGiven(parse('{"version":1,"capital":100000,"horizon":"3y","risk":"moderate","sectors":[]}')!)); // saved before the mark
});

test('one query per chosen sector, with the debt rule left off for lenders', () => {
  const q = queries(profile({ risk: 'conservative', sectors: ['it', 'bank'] }));
  assert.deepEqual(q.map(x => x.sector), ['it', 'bank']);
  assert.equal(q[0].max_de, 0.5);
  assert.equal(q[1].max_de, undefined);
  assert.ok(q.every(x => x.red_flags === 'none' && x.pledges === 'none' && x.min_score === 60));
});

test('with any sector, one query per size band the risk allows', () => {
  assert.deepEqual(queries(profile({ risk: 'conservative' })).map(x => x.cap), ['large']);
  assert.deepEqual(queries(profile({ risk: 'moderate' })).map(x => x.cap), ['large', 'mid']);
  const aggressive = queries(profile({ risk: 'aggressive' }));
  assert.deepEqual(aggressive.map(x => x.cap), ['large', 'mid', 'small']);
  assert.ok(aggressive.every(x => x.pledges === undefined && x.max_de === undefined));
  // Asked of the server: before, companies too small to show filled the page of small ones, and two in three that fit were never seen.
  assert.deepEqual(RISKS.map(risk => queries(profile({ risk }))[0].min_cap), [100_000, 30_000, 5_000]);
});

test('a company off the list says which of the profile’s checks it misses, and one on it says nothing', () => {
  const small = stock('SMALL', { score: 16, market_cap: 785, de: 1.62 });
  assert.deepEqual(misses(small, profile()), [
    'its score is 16, and yours asks for 55 or more', 'it is worth ₹785 crore, and yours asks for ₹30,000 crore or more', 'it owes 1.62× what its owners have in it, and yours allows 1×',
  ]);
  for (const risk of RISKS) for (const sectors of [[], ['it'], ['bank']]) {
    for (const over of [{}, { score: null }, { score: 58 }, { market_cap: 20_000 }, { market_cap: null }, { de: 0.7 }, { de: null }, { sector: 'bank', de: 8 }, { sector: null }, { pe: 51 }, { pe: null }]) {
      const s = stock('A', over), p = profile({ risk, sectors });
      assert.equal(misses(s, p).length === 0, fits(s, p), JSON.stringify([risk, sectors, over]));
    }
  }
});

test('fits checks size, score, debt and sector', () => {
  const p = profile({ risk: 'moderate' });
  assert.ok(fits(stock('A'), p));
  assert.ok(!fits(stock('B', { market_cap: 20_000 }), p)); // below mid-cap
  assert.ok(!fits(stock('C', { score: 50 }), p));
  assert.ok(!fits(stock('D', { de: 1.6 }), p));
  assert.ok(fits(stock('E', { sector: 'bank', de: 8 }), p)); // lenders' debt is their business
  assert.ok(!fits(stock('F', { price: null }), p));
  assert.ok(!fits(stock('G', { sector: 'auto' }), profile({ sectors: ['it'] })));
  assert.ok(fits(stock('H', { market_cap: 6_000, de: 2 }), profile({ risk: 'aggressive' })));
});

test('a very high price for its profit fits only someone who would add more after a fall, and a one-off gain can’t hide it', () => {
  const dear = stock('DEAR', { pe: 103 });
  assert.deepEqual(RISKS.map(risk => fits(dear, profile({ risk }))), [false, false, true]);
  assert.deepEqual(misses(dear, profile()), ['its price is 103 times a year’s profit, and yours allows 50']);
  const flattered = stock('GAIN', { pe: 30, one_off_gain: { text: 'x', figures: { pe: { without: [62, 70] } } } });
  assert.equal(carefulPe(flattered), 70);
  assert.ok(!fits(flattered, profile()) && fits(stock('OK', { pe: 50 }), profile()));
});

const symbols = (m: { stock: Candidate }[]) => m.map(x => x.stock.symbol);

test('a point of score changes nothing: in the same block of five the larger company goes first', () => {
  const a = stock('BIG', { score: 70.2, market_cap: 300_000 }), b = stock('SMALLER', { score: 74, market_cap: 200_000 }), c = stock('HIGHER', { score: 75, market_cap: 150_000 });
  assert.deepEqual(symbols(pick([a, b, c], profile(), 3)), ['HIGHER', 'BIG', 'SMALLER']);
});

test('one company of a group, and the government’s count as one', () => {
  assert.deepEqual([groupOf({ symbol: 'NMDC', name: 'NMDC' }), groupOf({ symbol: 'MAHABANK', name: 'Bank of Maharashtra' })], ['state', 'state']);
  assert.deepEqual([groupOf({ symbol: 'TCS', name: 'Tata Consultancy Services' }), groupOf({ symbol: 'TITAN', name: 'Titan Company' })], ['tata', 'titan']);
  assert.notEqual(groupOf({ symbol: 'A', name: 'Indian Hotels' }), groupOf({ symbol: 'B', name: 'Indian Energy Exchange' }));
  const rows = [stock('NMDC', { sector: 'metals', score: 90 }), stock('MAHABANK', { sector: 'bank', score: 89 }), stock('ITC', { sector: 'fmcg', score: 70 }), stock('SBIN', { sector: 'bank', score: 65 })];
  assert.deepEqual(symbols(pick(rows, profile(), 2)), ['NMDC', 'ITC']);
  assert.deepEqual(symbols(pick(rows, profile(), 3)), ['NMDC', 'MAHABANK', 'ITC']); // too few others: a shorter list would put more in each
});

test('at most half of a list is small where larger companies pass too', () => {
  const p = profile({ risk: 'aggressive', capital: 50_000 }), sectors = ['it', 'auto', 'bank', 'fmcg', 'pharma', 'energy'];
  const rows = sectors.flatMap((sector, i) => [stock(`S${i}`, { sector, market_cap: 8_000, score: 90 - i }), stock(`L${i}`, { sector, score: 60 - i })]);
  const m = pick(rows, p, 5);
  assert.equal(m.filter(x => x.stock.market_cap! < 30_000).length, 3);
  assert.equal(m.length, 5);
  assert.equal(pick(rows.filter(r => r.market_cap! < 30_000), p, 5).length, 5); // only small ones pass: they fill it
});

test('a company they own, or whose one share costs more than its part, makes room for another and is named', () => {
  const p = profile({ capital: 20_000 }), rows = [stock('OWN', { score: 90 }), stock('DEAR', { sector: 'auto', score: 85, price: 27_200 }), stock('A', { sector: 'bank', score: 70 }), stock('B', { sector: 'fmcg', score: 65 })];
  const owned = new Set(['OWN']);
  assert.deepEqual(symbols(pick(rows, p, 2, { owned, affordable: true })), ['A', 'B']);
  assert.deepEqual(symbols(pick(rows, p, 2)), ['OWN', 'DEAR']);
  const over = passedOver(rows, p, owned);
  assert.deepEqual([over.owned, over.dear].map(l => l.map(s => s.symbol)), [['OWN'], ['DEAR']]);
  // Under ₹10,000 no part is meant to buy a company, so the page shows who fits rather than an empty list.
  assert.deepEqual(passedOver(rows, profile({ capital: 500 }), owned).dear, []);
  assert.equal(pick(rows, profile({ capital: 500 }), 4, { affordable: true }).length, 4);
});

test('pick takes turns across sectors, drops duplicates and sizes each position', () => {
  const rows = [
    stock('IT1', { score: 90 }), stock('IT2', { score: 85 }), stock('IT3', { score: 80 }),
    stock('PH1', { sector: 'pharma', score: 70, price: 3000 }), stock('IT1', { score: 90 }),
    stock('SMALL', { market_cap: 1_000, score: 99 }),
  ];
  const m = pick(rows, profile({ capital: 100_000 }), 3);
  assert.deepEqual(m.map(x => x.stock.symbol), ['IT1', 'IT2', 'PH1']); // IT3 lost its turn to PH1
  assert.equal(m[0].shares, 10); // ₹10,000 a stock at ₹1,000
  assert.equal(m[2].shares, 3);
});

test('sizing keeps each position at ₹10,000 or more', () => {
  assert.deepEqual(sizing(profile({ capital: 100_000, risk: 'conservative' })), { holdings: 10, perStock: 10_000 });
  assert.deepEqual(sizing(profile({ capital: 500_000, risk: 'aggressive' })), { holdings: 7, perStock: 71_428 });
  assert.deepEqual(sizing(profile({ capital: 15_000 })), { holdings: 1, perStock: 15_000 });
});

test('reasons come from the numbers', () => {
  assert.deepEqual(reasons(stock('A', { de: 0 })), ['Return on equity 20%', 'Revenue up 12% a year over 3 years', 'Almost no debt']);
  assert.deepEqual(reasons(stock('H', { roe: 5, cagr: 2, de: 2, margin: 949, promoter: 62, pe: 30 })), ['Promoters hold 62%']);
  // Too good to take at face value: a warning elsewhere, never a reason.
  assert.deepEqual(reasons(stock('O', { roe: 88, cagr: 845, de: 2, margin: 92, pe: 30, promoter: 10 })), []);
  assert.deepEqual(reasons(stock('L', { sector: 'bank', roe: 5, cagr: 2, de: 0.1, margin: 53, pe: 30, promoter: 10 })), []);
  assert.deepEqual(reasons(stock('B', { roe: 5, cagr: 2, de: 2, margin: 5, promoter: 30, pe: 12 })), ['P/E 12.0']);
});

test('notes warn about short horizons and small amounts', () => {
  assert.equal(notes(profile()).length, 0);
  assert.match(notes(profile({ horizon: '3m' }))[0], /Three months/);
  assert.match(notes(profile({ capital: 30_000 }))[0], /index fund/);
});

test('parse rejects anything malformed', () => {
  const p = profile({ sectors: ['it', 'pharma'] });
  assert.deepEqual(parse(JSON.stringify(p)), p);
  for (const bad of [null, '', '{', '{"version":2}', JSON.stringify({ ...p, risk: 'yolo' }), JSON.stringify({ ...p, capital: -1 })]) {
    assert.equal(parse(bad), null, String(bad));
  }
});

test('removal: the nearest check from RULES that would drop a stock, with its figure now', () => {
  const p = profile({ risk: 'moderate' });
  const r = removal(stock('A', { score: 62, market_cap: 45_000, de: 0.4 }), p);
  // Score 62 is 13% above 55, market value 50% above ₹30,000 crore, debt 60% under the 1× line.
  assert.deepEqual(r.map(x => [x.check, x.now, x.threshold]), [['score', 62, 55], ['market_cap', 45_000, 30_000], ['pe', 25, 50], ['de', 0.4, 1]]);
  assert.equal(r[0].rule, 'its score falls below 55 (now 62)');
  assert.equal(r[1].rule, 'its market value falls below ₹30,000 crore (now ₹45,000 crore)');
  assert.equal(r[2].rule, 'its price rises above 50 times a year’s profit (now 25)');
  assert.equal(r[3].rule, 'its debt rises above 1× equity (now 0.40×)');
  assert.deepEqual(removal(stock('B', { sector: 'bank', de: 8 }), p).map(x => x.check), ['score', 'pe', 'market_cap']); // lenders: no debt line
  assert.ok(!removal(stock('C', { de: 3 }), profile({ risk: 'aggressive' })).some(x => x.check === 'de'));
  assert.equal(pick([stock('D', { score: 62, market_cap: 45_000, de: 0.4 })], p)[0].removal[0].check, 'score');
});

test('each note names the answer that caused it', () => {
  const p = profile({ horizon: '1y', risk: 'aggressive', capital: 30_000 });
  assert.deepEqual(notesByAnswer(p).map(n => n.answer), ['horizon', 'capital']);
  assert.deepEqual(notes(p), notesByAnswer(p).map(n => n.text));
});

test('checks: one phrase per rule, without the debt rule for lenders', () => {
  assert.deepEqual(checks(profile()), ['Worth ₹30,000 crore or more', 'Score 55 or more', 'Debt 1× equity or less', 'Price 50× a year’s profit or less', 'No pledged shares', 'No red-flag filings']);
  assert.equal(checks(profile({ risk: 'conservative' }))[0], 'Worth ₹1 lakh crore or more');
  assert.deepEqual(checks(profile({ risk: 'aggressive' })), ['Worth ₹5,000 crore or more', 'Score 50 or more', 'No red-flag filings']);
  assert.ok(!checks(profile({ sectors: ['bank', 'nbfc'] })).some(c => c.startsWith('Debt')));
  assert.ok(checks(profile({ sectors: ['bank', 'it'] })).some(c => c.startsWith('Debt')));
  for (const r of RISKS) assert.ok(RISK_ANSWERS[r].answer && RISK_ANSWERS[r].short);
});

test('the spread in one sentence, never one company for a tiny amount', () => {
  assert.equal(spreadSentence(profile()), '10 companies, about ₹10,000 in each.');
  assert.equal(spreadSentence(profile({ capital: 15_000 })), 'One company, about ₹15,000.');
  assert.match(spreadSentence(profile({ capital: 5_000 })), /^Too little to spread/);
});

test('shares under extra watch are never suggested, and the ones that would have passed are named', () => {
  const p = profile({ risk: 'moderate' });
  const listed = { level: 'caution' };
  assert.deepEqual(pick([stock('A', { watch: listed }), stock('B', { watch: { level: 'none' } }), stock('C', { watch: null })], p, 3).map(m => m.stock.symbol).sort(), ['B', 'C']);
  assert.ok(fits(stock('A', { watch: listed }), p), 'the profile’s own rules say nothing about it, so a share someone holds isn’t called outside them');
  const pages = [
    { watch_as_of: '2026-12-24', left_out: [stock('A', { watch: listed }), stock('LOW', { watch: listed, score: 10 })] },
    { watch_as_of: '2026-12-24', left_out: [stock('A', { watch: listed }), stock('B', { watch: listed })] },
  ];
  assert.deepEqual([watchLeftOut(pages, p).asOf, watchLeftOut(pages, p).stocks.map(s => s.symbol)], ['2026-12-24', ['A', 'B']]);
  assert.equal(watchLeftOut([...pages, { watch_as_of: null }], p).asOf, null, 'one part without a recent list, and we can’t say they were left out');
  assert.equal(watchLeftOut([null], p).asOf, null);
});

test('a figure that a one-off gain lifts is not a reason', () => {
  const lifted = stock('A', { pe: 8, de: 1, promoter: 10, cagr: 2 });
  assert.deepEqual(reasons(lifted), ['Return on equity 20%', 'Net margin 18%', 'P/E 8.0']);
  assert.deepEqual(reasons({ ...lifted, one_off_gain: { text: 'x', figures: { roe: {}, pe: {} } } }), ['Net margin 18%']);
});
