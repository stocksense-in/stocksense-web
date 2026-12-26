// node --test lib/notes.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Dividends, Financials, Holders, ScoreDetail, StockOut } from './api.ts';
import { debtCheck, priceCheck, promoterCheck } from './checklist.ts';
import { addStock, emptyHoldings, importPaper, parse as parseHoldings, setNote as setHoldingNote } from './checkup.ts';
import { growthOf } from './compare.ts';
import {
  addSellIf, due, EMPTY_NOTE, LINES, lookedAgain, makeNote, notSo, noteStatus, offered, ownRecord, readNote, reading, reasonWords, review, saleOptions, withWhy, writtenWhen,
  type BuyNote, type ReasonId, type SellId,
} from './notes.ts';
import { applyStops, buy, newPortfolio, parse, sell, setNote, type Portfolio } from './paper.ts';
import { GOOD, ODD } from './profile.ts';

const DAY0 = new Date('2026-10-01T05:00:00Z');
const after = (days: number) => new Date(DAY0.getTime() + days * 86_400_000);

interface Company {
  price?: number | null; pe?: number | null; peMedian?: number | null; roe?: number | null; roeMedian?: number | null; de?: number | null; deMedian?: number | null;
  sales?: number[]; lastYear?: number; profits?: number[]; quarter?: string; basis?: string; promoter?: number | null; pledged?: number | null; ownersAt?: string;
  dividend?: number | null; lastDividend?: string | null; lender?: boolean; sector?: string; splits?: string[]; gain?: StockOut['one_off_gain'];
}
const QUARTERS = ['2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30', '2026-12-31'];

/** A company as the API gives it, read with the site's own checks. */
function company(c: Company = {}, now = DAY0) {
  const { price = 1000, pe = 20, peMedian = 22, roe = 22, roeMedian = 13, de = 0.1, deMedian = 0.4, sales = [100, 115, 130, 150], lastYear = 2026, profits = [10, 10, 10, 10], quarter = '2026-06-30',
    basis = 'consolidated', promoter = 52, pledged = 0, ownersAt = '2026-06-30', dividend = 20, lastDividend = '2026-07-01', lender = false, sector = 'IT Services', splits = [], gain = null } = c;
  const part = (metric: string, median: number | null) => ({ metric, verdict: null, note: null, peers: median === null ? null : { median, peers: 40 } });
  const score = { breakdown: [part('pe', peMedian), part('roe', roeMedian), part('de', deMedian)] } as unknown as ScoreDetail;
  const upto = QUARTERS.slice(0, QUARTERS.indexOf(quarter) + 1).slice(-4);
  const fin = { basis, quarters: upto.map((period_end, i) => ({ period_end, net_profit: profits[i] })), years: sales.map((revenue, i) => ({ fiscal_year: lastYear - sales.length + 1 + i, revenue, net_profit: 30 })) } as unknown as Financials;
  const holders = promoter === null ? null : { quarters: [{ quarter_end: ownersAt, promoter_pct: promoter, promoter_pledged_pct: pledged }], pledge: null } as unknown as Holders;
  const dividends = dividend === null ? null : { ttm_per_share: dividend, last_dividend: lastDividend && { ex_date: lastDividend, per_share: 5 }, capital_actions: splits.map(ex_date => ({ ex_date, kind: 'split', subject: '' })) } as unknown as Dividends;
  const stock = { symbol: 'ACME', market_cap: 1e5, price, pe, roe, de, promoter, sector, sector_label: sector, one_off_gain: gain };
  const input = { stock, score, fin, holders, events: null, lender };
  return reading({ stock, score, fin, holders, dividends, lender, growth: growthOf(fin, sales.length > 3 && sales[sales.length - 4] > 0 ? ((sales[sales.length - 1] / sales[sales.length - 4]) ** (1 / 3) - 1) * 100 : null), checks: { debt: debtCheck(input), price: priceCheck(input), promoters: promoterCheck(holders, promoter) } }, now);
}
const noted = (reasons: ReasonId[], c: Company = {}, more: { sellIf?: SellId[]; sellWords?: string } = {}): BuyNote => makeNote({ ...EMPTY_NOTE, reasons, ...more }, company(c).facts, DAY0)!;
const one = (id: ReasonId, then: Company, now: Company) => review(noted([id], then), company(now, after(100)), null).lines[0];

test('the lines are the ones the profile page uses', () => {
  assert.deepEqual(LINES, { roe: GOOD.roe, cagr: GOOD.cagr, oddRoe: ODD.roe, oddCagr: ODD.cagr });
});

test('a reason that is so says its figure, and one that is not says so', () => {
  const good = company();
  assert.deepEqual(notSo({ reasons: ['debt', 'growth', 'roe', 'price', 'dividend', 'owners', 'tip'] }, good), []);
  assert.equal(good.answers.debt?.text, 'Its debt is 0.1 times its equity, which is low.');
  assert.equal(company({ de: 1.8 }).answers.debt?.text, 'Its debt is 1.8 times its equity, which is high for this kind of company.');
  const poor = company({ de: 1.8, sales: [100, 100, 100, 95], roe: 8, pe: 60, dividend: 0, lastDividend: null, promoter: 40, pledged: 30 });
  assert.equal(notSo({ reasons: ['debt', 'growth', 'roe', 'price', 'dividend', 'owners'] }, poor).length, 6);
  assert.match(poor.answers.owners!.text, /pledged 30%/);
});

test('reasons that do not fit a lender or a loss are not offered', () => {
  const ids = (c: Company) => offered(company(c)).map(r => r.id);
  assert.ok(!ids({ lender: true, sector: 'Banking' }).includes('debt'));
  const loss = ids({ profits: [-10, -10, -10, -10] });
  assert.ok(!loss.includes('roe') && !loss.includes('price') && loss.includes('debt'));
  assert.deepEqual(offered(null).map(r => r.id), ['tip', 'rising']);
  assert.ok(!ids({ de: null }).includes('debt') && !ids({ promoter: null }).includes('owners') && !ids({ de: -2 }).includes('debt'));
});

test('a lender is measured against other lenders', () => {
  assert.equal(company({ lender: true, roe: 14, roeMedian: 13 }).answers.roe?.stand, 'yes');
  assert.equal(company({ lender: true, roe: 11, roeMedian: 13 }).answers.roe?.stand, 'no');
});

test('figures too odd to trust are neither yes nor no', () => {
  assert.equal(company({ roe: 90 }).answers.roe?.stand, 'unsure');
  assert.equal(company({ sales: [10, 100, 500, 900] }).answers.growth?.stand, 'unsure');
  assert.equal(company({ pe: 3 }).answers.price?.stand, 'unsure');
  assert.equal(company({ dividend: 0, lastDividend: '2025-09-20' }).answers.dividend?.stand, 'unsure');
});

test('then and now: what holds and what changed', () => {
  const held = one('debt', { de: 0.1 }, { de: 0.4, quarter: '2026-09-30' });
  assert.equal(held.state, 'holds');
  assert.equal(held.text, 'You bought it because it owed little: debt was 0.1 times its equity then, 0.4 now.');
  const gone = one('debt', { de: 0.1 }, { de: 1.8, quarter: '2026-09-30' });
  assert.equal(gone.state, 'changed');
  assert.match(gone.text, /0\.1 times its equity then, 1\.8 now\. That is high for this kind of company\.$/);
  assert.equal(one('roe', {}, { roe: 9, quarter: '2026-09-30' }).state, 'changed');
  assert.equal(one('owners', {}, { promoter: 20, ownersAt: '2026-09-30' }).state, 'changed');
  assert.equal(one('dividend', {}, { dividend: 0, lastDividend: null }).state, 'changed');
  assert.equal(one('debt', { de: 1.8 }, { de: 1.9 }).state, 'never');
  assert.equal(one('debt', { de: 1.8 }, { de: 0.2, quarter: '2026-09-30' }).state, 'holds');
});

test('a corrected figure or a new way of counting is not a change in the company', () => {
  assert.equal(one('debt', { de: 0.1 }, { de: 1.8 }).state, 'unknown'); // no new results
  assert.match(one('debt', { de: 0.1 }, { de: 1.8 }).text, /isn’t a change in the company/);
  assert.equal(one('roe', {}, { roe: 9, quarter: '2026-09-30', basis: 'standalone' }).state, 'unknown');
  assert.equal(one('growth', {}, { sales: [100, 100, 100, 101], quarter: '2026-09-30' }).state, 'unknown'); // the same year, restated
  assert.equal(one('growth', {}, { sales: [100, 100, 100, 101], lastYear: 2027, quarter: '2026-09-30' }).state, 'changed');
  assert.equal(one('price', {}, { pe: 60, sector: 'Banking', quarter: '2026-09-30' }).state, 'unknown');
  assert.equal(one('price', {}, { pe: 60, price: 1000 }).state, 'unknown'); // the price didn't move, so the profit figure did
  assert.equal(one('price', {}, { pe: 60, price: 3000 }).state, 'changed');
});

test('a missing figure is never compared', () => {
  for (const [id, gone] of [['debt', { de: null }], ['roe', { roe: null }], ['price', { pe: null }], ['owners', { promoter: null }], ['dividend', { dividend: null }], ['growth', { sales: [] }]] as [ReasonId, Company][]) {
    const l = one(id, {}, gone);
    assert.equal(l.state, 'unknown', id);
    assert.doesNotMatch(l.text, /null|NaN|undefined/);
  }
  assert.equal(review(noted(['debt']), null, -20).lines[0].state, 'unknown');
  const blank = makeNote({ ...EMPTY_NOTE, reasons: ['debt'] }, null, DAY0)!;
  assert.equal(review(blank, company({ de: 1.8 }), null).lines[0].state, 'unknown');
  assert.equal(review(blank, company(), null).lines[0].state, 'holds');
});

test('a company that starts losing money loses the reasons that rest on a profit', () => {
  const now: Company = { pe: null, roe: -4, quarter: '2026-09-30', profits: [-1, -5, -5, -5] };
  assert.equal(one('price', {}, now).state, 'changed');
  assert.match(one('roe', {}, now).text, /losing money now/);
});

test('a price fall alone never breaks a reason, and a rise never mends one', () => {
  const all: ReasonId[] = ['debt', 'growth', 'roe', 'price', 'dividend', 'owners'];
  for (const drop of [0.9, 0.6, 0.3, 0.1]) {
    const r = review(noted(all), company({ price: 1000 * drop, pe: 20 * drop }, after(100)), (drop - 1) * 100);
    assert.equal(r.changed, 0, String(drop));
    assert.match(r.price!, /below what you paid, but every reason .* still holds/);
  }
  const up = review(noted(['debt']), company({ de: 1.8, quarter: '2026-09-30' }, after(100)), 25);
  assert.equal(up.price, 'The price is 25% above what you paid, but one of your reasons no longer holds. A higher price doesn’t bring a reason back.');
  assert.equal(noteStatus(up), '1 reason has changed');
  assert.equal(review(noted(['tip']), company(), -30).price, null);
  assert.equal(review(noted(['debt'], { de: 1.8 }), company({ de: 1.8 }), -30).price, null);
});

test('dividends a share are not set beside each other across a split', () => {
  const l = one('dividend', { dividend: 20 }, { dividend: 10, splits: ['2026-11-01'] });
  assert.equal(l.state, 'holds');
  assert.doesNotMatch(l.text, /₹20/);
  assert.match(l.text, /split or bonus/);
});

test('nothing tells anyone what to do with the shares', () => {
  const texts = (['debt', 'growth', 'roe', 'price', 'dividend', 'owners', 'tip', 'rising'] as ReasonId[]).flatMap(id => [one(id, {}, {}).text, one(id, {}, { de: 3, roe: 2, pe: 90, price: 4000, dividend: 0, lastDividend: null, promoter: 12, quarter: '2026-09-30', ownersAt: '2026-09-30' }).text]);
  for (const t of texts) assert.doesNotMatch(t, /\b(should|sell|hold on|best|recommend)/i);
});

test('it is time to look again after new results, after a first month, and then every three', () => {
  const n = noted(['debt']);
  assert.equal(due(n, '2026-06-30', after(29)), null);
  assert.equal(due(n, '2026-06-30', after(30)), 'first');
  const once = lookedAgain(n, '2026-06-30', after(30));
  assert.equal(due(once, '2026-06-30', after(119)), null);
  assert.equal(due(once, '2026-06-30', after(120)), 'time');
  assert.equal(due(n, '2026-09-30', after(20)), 'results');
  const seen = lookedAgain(n, '2026-09-30', after(20));
  assert.equal(due(seen, '2026-09-30', after(100)), null);
  assert.equal(due(seen, '2026-12-31', after(100)), 'results');
  assert.equal(due(n, null, after(20)), null);
});

test('what would make them sell can be added without touching the reasons or their figures', () => {
  const n = noted(['debt']), more = addSellIf(n, { sellIf: ['gone'], sellWords: '' }, after(40))!;
  assert.deepEqual([more.at, more.then, more.reasons, more.sellIf, more.sellAt], [n.at, n.then, n.reasons, ['gone'], after(40).toISOString()]);
  assert.deepEqual(readNote(JSON.parse(JSON.stringify(more))), more);
  assert.equal(addSellIf(n, { sellIf: [], sellWords: '  ' }, after(40)), null);
});

test('what has been filed since is said, whatever the reason was', () => {
  const news = (id: ReasonId, now: Company) => review(noted([id]), company(now, after(40)), null).news;
  assert.deepEqual(news('rising', {}), ['No new results have come out since you wrote this.']);
  assert.match(news('debt', {})[0], /the same ones/);
  assert.deepEqual(news('rising', { quarter: '2026-09-30', ownersAt: '2026-09-30', promoter: 48.5 }), ['New results have come out since you wrote this.', 'Its promoters held 52% then and hold 48.5% now.']);
  assert.match(news('tip', { ownersAt: '2026-09-30' })[1], /as much as before/);
  assert.equal(news('owners', { ownersAt: '2026-09-30', promoter: 40 }).length, 1); // its own line says it
  assert.deepEqual(review(makeNote({ ...EMPTY_NOTE, reasons: ['tip'] }, null, DAY0)!, company(), null).news, []);
});

test('saved notes are read carefully', () => {
  const n = noted(['debt', 'tip'], {}, { sellIf: ['gone'], sellWords: '  Its debt doubles ' });
  assert.deepEqual(readNote(JSON.parse(JSON.stringify(n))), n);
  assert.equal(n.sellWords, 'Its debt doubles');
  for (const bad of [null, 'x', {}, { v: 2 }, { v: 1, at: 'never', reasons: ['debt'] }, { v: 1, at: DAY0.toISOString(), reasons: ['nonsense'] }]) assert.equal(readNote(bad), null);
  assert.equal(readNote({ v: 1, at: DAY0.toISOString(), reasons: ['debt'], then: { day: '2026-10-01', de: 'low' } })?.then?.de, null);
  assert.equal(makeNote(EMPTY_NOTE, company().facts, DAY0), null);
  assert.equal(makeNote({ ...EMPTY_NOTE, words: 'a'.repeat(900) }, null, DAY0)?.words?.length, 280);
  assert.equal(reasonWords(['debt', 'dividend']), 'it owes little; it pays dividends');
  assert.equal(writtenWhen(n, '2026-10-01'), 'when you bought');
  assert.equal(writtenWhen(n, '2026-09-01'), '30 days after you first bought');
});

const ok = <T extends { ok: boolean }>(r: T) => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const bought = (note?: BuyNote): Portfolio => ok(buy(newPortfolio(DAY0), { symbol: 'ACME', qty: 10, price: 1000, stopPct: 8, note }, DAY0)).portfolio;

test('a practice note survives saving, buying more, selling some and a safety sale', () => {
  const n = noted(['debt'], {}, { sellIf: ['gone'] });
  let p = parse(JSON.stringify(bought(n)))!;
  p = ok(buy(p, { symbol: 'ACME', qty: 1, price: 900 }, after(1))).portfolio; // as the classic page buys
  assert.deepEqual(p.positions[0].note, n);
  const r = ok(withWhy(sell(p, 'ACME', 5, 1100, after(2)), 'gone'));
  assert.deepEqual([r.trade.why, r.trade.note, r.portfolio.trades.at(-1)?.why, r.portfolio.positions[0].note], ['gone', n, 'gone', n]);
  assert.deepEqual(applyStops(r.portfolio, { ACME: 700 }, after(3)).hit[0].note, n);
  assert.equal('note' in setNote(p, 'ACME', null).positions[0], false);
  assert.equal('note' in bought().positions[0], false);
});

test('a check-up note survives saving and more shares, and stays with the shares it is about', () => {
  const n = noted(['debt']);
  let s = addStock(emptyHoldings(), { symbol: 'ACME', qty: 5, avg: 900 });
  s = parseHoldings(JSON.stringify(setHoldingNote(s, 1, n)))!;
  s = addStock(s, { symbol: 'ACME', qty: 5, avg: 1100 });
  const note = (x: typeof s) => { const h = x.holdings[0]; return h.kind === 'stock' ? h.note : undefined; };
  assert.deepEqual(note(s), n);
  assert.equal(note(importPaper(s, bought())), undefined); // virtual shares take the place of the real ones
  const mine = noted(['tip']);
  const virtual = importPaper(s, bought(mine));
  assert.deepEqual(note(virtual), mine);
  assert.deepEqual(note(importPaper(virtual, bought())), mine);
  assert.equal(parseHoldings(JSON.stringify({ ...s, holdings: [{ ...s.holdings[0], note: 'junk' }] }))?.holdings.length, 1);
});

test('selling offers what was written first', () => {
  const o = saleOptions(noted(['debt'], {}, { sellIf: ['need'], sellWords: 'Debt doubles' }));
  assert.deepEqual(o.slice(0, 2).map(x => [x.id, x.written]), [['words', true], ['need', true]]);
  assert.equal(new Set(o.map(x => x.id)).size, o.length);
  assert.ok(!saleOptions(noted(['debt'])).some(x => x.id === 'words'));
});

test('the record counts closed sales and rupees, and says how few there are', () => {
  const n = noted(['debt'], {}, { sellIf: ['gone'] });
  let p = bought(n);
  const sale = (price: number, why: 'gone' | 'worried' | null) => { p = ok(withWhy(sell(p, 'ACME', 2, price, after(5)), why)).portfolio; };
  sale(1100, 'gone'); sale(900, 'worried');
  assert.equal(ownRecord(p.trades), null);
  sale(1200, null);
  p = applyStops(p, { ACME: 800 }, after(6)).portfolio;
  const r = ownRecord(p.trades)!;
  assert.deepEqual([r.count, r.made], [4, 2]);
  assert.deepEqual(r.sales.map(x => x.count), [1, 1, 1, 1]);
  assert.equal(r.sales.reduce((s, x) => s + x.count, 0), r.count);
  assert.deepEqual(r.reasons.map(x => [x.label, x.count]), [['It owes little', 4]]);
  assert.match(r.note, /only 4 sales/);
  assert.equal(ownRecord(bought().trades), null);
});

test('a return on equity that a one-off gain lifts over the line is unsure', () => {
  const gain = (least: number | null) => ({ text: 'Its profit holds ₹60 crore of gains.', figures: { roe: { without: least === null ? null : [least, 18], word: null } } });
  assert.equal(company({ roe: 22 }).answers.roe!.stand, 'yes');
  assert.deepEqual([company({ roe: 22, gain: gain(9) }).answers.roe!].map(a => [a.stand, a.tail]), [['unsure', 'Its profit holds ₹60 crore of gains.']]);
  assert.equal(company({ roe: 22, gain: gain(null) }).answers.roe!.stand, 'unsure');
  assert.equal(company({ roe: 22, gain: gain(16) }).answers.roe!.stand, 'yes'); // good without it too
  assert.equal(company({ roe: 12, gain: gain(2) }).answers.roe!.stand, 'no');
});
