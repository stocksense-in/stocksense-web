// node --test lib/lookBack.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lessonById } from './course.ts';
import { basisOf, lookBack, readStood, spanOf, toLookBackOn, type Basis, type LookInput } from './lookBack.ts';
import type { BuyNote, ReasonId, Stand } from './notes.ts';
import { applyActions, buy, habits, newPortfolio, parse, sell, spellOf, type Close, type Portfolio, type Spell } from './paper.ts';

const note = (reasons: ReasonId[], stands: Partial<Record<ReasonId, Stand>> = {}, more: Partial<BuyNote> = {}): BuyNote =>
  ({ v: 1, at: '2026-11-12T06:00:00.000Z', reasons, sellIf: [], then: { stands } as BuyNote['then'], ...more });
const spell = (gainPct: number, marketPct: Spell['marketPct'] = 0, more: Partial<Spell> = {}): Spell => ({ openedAt: '2026-11-12T06:00:00.000Z', from: '2026-11-12', to: '2026-12-24', buys: 1, cost: 10_000, gainPct, marketPct, ...more });
const look = (n: BuyNote | null, s: Spell, more: Partial<LookInput> = {}) => lookBack({ note: n, lateDays: 0, spell: s, startCash: 100_000, stood: null, ...more })!;

const NOTES: Record<Basis, [BuyNote | null, number]> = {
  true: [note(['debt', 'rising'], { debt: 'yes' }), 0], part: [note(['debt', 'growth'], { debt: 'yes', growth: 'no' }), 0], untrue: [note(['growth'], { growth: 'no' }), 0],
  tip: [note(['tip', 'rising']), 0], rising: [note(['rising']), 0], own: [note([], {}, { words: 'I use its app' }), 0], late: [note(['debt'], { debt: 'yes' }), 12], none: [null, 0],
};

test('what a buy rested on comes from the note and that day’s figures alone', () => {
  for (const [basis, [n, late]] of Object.entries(NOTES)) assert.equal(basisOf(n, late), basis);
  assert.equal(basisOf(note(['debt']), 0), 'own'); // its figure wasn't known that day
  assert.equal(basisOf({ ...note(['debt']), then: null }, 0), 'own');
  assert.equal(basisOf(note([], {}, { sellIf: ['need'] }), 0), 'none');
});

test('the price never changes what is said about the decision', () => {
  for (const [n, lateDays] of Object.values(NOTES)) {
    const said = [30, 0, -30].map(g => JSON.stringify(look(n, spell(g), { lateDays }).decision));
    assert.equal(new Set(said).size, 1);
  }
});

test('a rise is never called a good decision, nor a fall a bad one', () => {
  for (const [basis, [n, lateDays]] of Object.entries(NOTES)) {
    const up = look(n, spell(20), { lateDays }).together, down = look(n, spell(-20), { lateDays }).together;
    assert.match(up, /doesn’t|don’t|can’t|not /, basis);
    assert.doesNotMatch(`${up} ${down}`, /\b(well done|great|good decision|bad decision|should|recommend|best)\b/i, basis);
    assert.notEqual(up, down);
  }
  assert.match(look(note(['rising']), spell(4.4)).together, /same choice can fall just as easily/);
  assert.match(look(note(['debt'], { debt: 'yes' }), spell(-5.9)).together, /doesn’t make this a mistake/);
});

test('the outcome is set beside the market over the same days', () => {
  const lines = (g: number, m: Spell['marketPct'], more: Partial<Spell> = {}) => look(null, spell(g, m, more)).outcome.join(' ');
  assert.equal(lines(-5.9, -0.07), 'After 6 weeks the price is 5.9% below what you paid. NIFTY 50 fell 0.1% over the same days, so your shares did 5.8 points worse.');
  assert.match(lines(10, 9.5), /about as well as the market\. Most of that was the whole market/);
  assert.match(lines(-10, -8), /2 points worse\. Most of that was the whole market/);
  assert.doesNotMatch(lines(10, 4), /whole market/);
  assert.doesNotMatch(lines(10, -9), /whole market/);
  assert.match(lines(0.4, 0.02), /about what you paid\. NIFTY 50 didn’t move/);
  assert.match(lines(5, null), /didn’t load/);
  assert.doesNotMatch(lines(5, 'soon'), /NIFTY/);
  assert.match(lines(5, 2, { buys: 2 }), /on average.*with the same money put in when you did/);
});

test('one lesson, for the gap that matters most, and none without a gap', () => {
  const id = (n: BuyNote | null, more: Partial<LookInput> = {}, s = spell(5)) => look(n, s, more).lesson?.id ?? null;
  const good = note(['debt'], { debt: 'yes' }, { sellIf: ['gone'] });
  assert.equal(id(good), null);
  assert.equal(id(note(['debt'], { debt: 'yes' })), 'selling');
  assert.equal(id(NOTES.tip[0]), 'tips');
  assert.equal(id(NOTES.rising[0]), 'mistakes');
  assert.equal(id(NOTES.untrue[0]), 'reading');
  assert.equal(id(null), 'selling');
  assert.equal(id(good, {}, spell(5, 0, { cost: 30_000 })), 'sizing');
  assert.equal(id(good, { stood: { debt: 'changed' } }), 'selling');
  const sold = (why: 'worried' | 'up' | 'gone', planned = false) => ({ sale: { why, planned, safety: false, stood: null } });
  assert.equal(id(good, sold('worried')), 'mistakes');
  assert.equal(id(good, sold('up')), 'selling');
  assert.equal(id(good, sold('gone', true)), null);
  for (const l of ['tips', 'mistakes', 'reading', 'selling', 'sizing']) assert.ok(lessonById(l), l);
});

test('deciding when to sell after buying isn’t counted as part of the buy', () => {
  const said = (n: BuyNote) => look(n, spell(5)).decision[1];
  const ends = { sellIf: ['gone' as const] };
  assert.equal(said(note(['debt'], { debt: 'yes' }, ends)).ok, true);
  assert.equal(said(note(['debt'], { debt: 'yes' }, { ...ends, sellAt: '2026-12-20T06:00:00.000Z' })).ok, null);
  assert.equal(said(note(['debt'], { debt: 'yes' })).ok, false);
});

test('a sale is told apart from the buy, and from what it made', () => {
  const n = note(['debt'], { debt: 'yes' }, { sellIf: ['limit'] });
  const sale = (more: object) => look(n, spell(-9, 0, { to: '2026-11-13' }), { sale: { why: null, planned: false, safety: false, stood: { debt: 'holds' }, ...more } }).sale;
  assert.match(sale({ why: 'worried' })!, /the price decided and not the company\. By our figures, the reason we could check still held/);
  assert.match(sale({ why: 'limit', planned: true })!, /written down beforehand/);
  assert.match(sale({ safety: true, stood: null })!, /only follows the price/);
  assert.match(sale({ why: 'gone', stood: { debt: 'changed' } })!, /one of your reasons no longer held/);
  assert.equal(sale({ stood: null }), null);
  assert.equal(lookBack({ note: n, lateDays: 0, spell: spell(5, 0, { to: '2026-11-15' }), startCash: 1e5, stood: null }), null); // too soon, while still held
});

test('a reason that has gone since is put ahead of the price', () => {
  assert.match(look(note(['debt'], { debt: 'yes' }), spell(30), { stood: { debt: 'changed' } }).together, /^Since you bought, one of your reasons has stopped being true/);
});

test('lengths of time read naturally', () => {
  assert.deepEqual(['2026-11-12', '2026-11-13', '2026-12-24', '2027-04-12', '2027-11-12'].map(d => spanOf('2026-11-12', d)), ['less than a day', '1 day', '6 weeks', '5 months', '1 year']);
  assert.equal(readStood('x'), null);
  assert.deepEqual(readStood({ debt: 'holds', roe: 5 }), { debt: 'holds' });
});

// ── the shares beside NIFTY 50 ──────────────────────────────────────────────

const bar = (day: string, close: number): Close => ({ t: Date.parse(`${day}T10:00:00Z`) / 1000, close });
const NIFTY = [bar('2026-11-11', 100), bar('2026-11-12', 100), bar('2026-11-20', 110), bar('2026-12-01', 121), bar('2026-12-24', 121)];
const at = (day: string) => new Date(`${day}T06:00:00Z`);
const must = <T extends { ok: boolean }>(r: T) => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const buys = (p: Portfolio, day: string, qty: number, price: number) => must(buy(p, { symbol: 'A', qty, price, priceDay: day }, at(day))).portfolio;
const near = (a: unknown, b: number) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('the same rupees on the same days, through a second buy and a part sale', () => {
  let p = buys(newPortfolio(at('2026-11-12')), '2026-11-12', 10, 100);
  near(spellOf(p, 'A', { price: 90, day: '2026-12-24' }, NIFTY)!.gainPct, -10);
  near(spellOf(p, 'A', { price: 90, day: '2026-12-24' }, NIFTY)!.marketPct, 21);
  p = buys(p, '2026-11-20', 10, 110);
  const two = spellOf(p, 'A', { price: 105, day: '2026-12-24' }, NIFTY)!;
  assert.deepEqual([two.from, two.buys, two.cost], ['2026-11-12', 2, 2100]);
  near(two.gainPct, 0);
  near(two.marketPct, (10 * 121 + 10 * 121) / 2100 * 100 - 100);
  const part = must(sell(p, 'A', 5, 105, new Date('2026-12-01T11:00:00Z')));
  const sold = spellOf(part.portfolio, 'A', { sale: part.trade.id }, NIFTY)!;
  assert.equal(sold.to, '2026-12-01');
  near(sold.marketPct, two.marketPct as number);
  const rest = spellOf(part.portfolio, 'A', { price: 105, day: '2026-12-24' }, NIFTY)!;
  assert.equal(rest.cost, 1575);
  near(rest.marketPct, two.marketPct as number);
});

test('a bonus changes the shares and not the gain; buying again starts afresh', () => {
  let p = buys(newPortfolio(at('2026-11-12')), '2026-11-12', 10, 100);
  p = applyActions(p, { A: [{ ex_date: '2026-11-20', shares: 2, dividend: null, other: null, subject: 'Bonus 1:1' }] }, { A: { price: 55, day: '2026-11-20' } }).portfolio;
  assert.equal(p.positions[0].qty, 20);
  near(spellOf(p, 'A', { price: 55, day: '2026-12-24' }, NIFTY)!.gainPct, 10);
  const out = must(sell(p, 'A', 20, 55, new Date('2026-11-20T11:00:00Z')));
  near(spellOf(out.portfolio, 'A', { sale: out.trade.id }, NIFTY)!.gainPct, 10);
  const again = buys(out.portfolio, '2026-12-01', 5, 50);
  assert.equal(spellOf(again, 'A', { price: 50, day: '2026-12-24' }, NIFTY)!.from, '2026-12-01');
});

test('nothing is claimed when the days or the log don’t reach', () => {
  const p = buys(newPortfolio(at('2026-11-12')), '2026-11-12', 10, 100), now = { price: 100, day: '2026-12-24' };
  assert.equal(spellOf(p, 'A', now, null)!.marketPct, null);
  assert.equal(spellOf(p, 'A', now, NIFTY.slice(2))!.marketPct, null);
  assert.equal(spellOf(p, 'A', { price: 100, day: '2026-11-12' }, NIFTY)!.marketPct, 'soon');
  const sunday = must(buy(newPortfolio(at('2026-11-15')), { symbol: 'A', qty: 1, price: 100, priceDay: '2026-11-13' }, at('2026-11-15'))).portfolio;
  assert.deepEqual([spellOf(sunday, 'A', now, NIFTY)!.from, spellOf(sunday, 'A', now, NIFTY)!.openedAt.slice(0, 10)], ['2026-11-13', '2026-11-15']); // a note written with it isn't late
  assert.equal(spellOf({ ...p, trades: [] }, 'A', now, NIFTY), null);
  assert.equal(spellOf(p, 'A', { sale: 99 }, NIFTY), null);
});

test('a portfolio saved before any of this loads and can be looked back on', () => {
  const old = '{"version":1,"startedAt":"2026-11-12T06:00:00.000Z","startCash":100000,"cash":99100,"positions":[{"symbol":"A","name":"A","sector":null,"qty":5,"avgCost":100,"buyCharges":1,"stopPct":null,"openedAt":"2026-11-12"}],"trades":[{"id":1,"at":"2026-11-12T11:00:00.000Z","symbol":"A","side":"BUY","qty":10,"price":100,"charges":2,"reason":"order","pnl":null},{"id":2,"at":"2026-12-01T11:00:00.000Z","symbol":"A","side":"SELL","qty":5,"price":120,"charges":17,"reason":"order","pnl":82}],"nextId":3}';
  const p = parse(old)!;
  assert.equal(JSON.stringify(p), old);
  const l = look(null, spellOf(p, 'A', { sale: 2 }, NIFTY)!, { sale: { why: null, planned: false, safety: false, stood: null } });
  assert.equal(l.basis, 'none');
  assert.match(l.outcome[0], /was 20% above/);
});

test('no habit asks for a sale, and knowing why comes before owning more', () => {
  const p = buys(newPortfolio(at('2026-11-12')), '2026-11-12', 10, 100);
  const all = habits(p, { A: 100 }, at('2026-11-13'), () => false);
  assert.deepEqual(all.map(h => h.id), ['first-trade', 'stops', 'reasons', 'patience', 'diversify', 'sizing']);
  assert.equal(all[2].progress, '0/1 written');
  assert.ok(habits(p, { A: 100 }, at('2026-11-13'), () => true)[2].done);
  assert.ok(!habits({ ...p, positions: [] }, {}, at('2026-11-13'), () => true)[2].done);
});

test('an ETF’s sale isn’t looked back on, because nobody was asked why they bought it', () => {
  const at = new Date('2026-11-12T06:00:00.000Z');
  let p = newPortfolio(at);
  for (const o of [{ symbol: 'INFY', etf: undefined }, { symbol: 'GOLDBEES', etf: 'listed' as const }]) {
    for (const r of [buy(p, { ...o, name: o.symbol, sector: null, qty: 2, price: 100 }, at)]) { assert.ok(r.ok); p = r.portfolio; }
    const s = sell(p, o.symbol, 1, 110, at);
    assert.ok(s.ok); p = s.portfolio;
  }
  assert.equal(p.trades.filter(x => x.side === 'SELL').length, 2);
  assert.deepEqual(toLookBackOn(p.trades).map(x => x.symbol), ['INFY']);
});
