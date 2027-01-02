// node --test lib/checklist.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CompanyEvents, Financials, Holders, HolderQuarter, ScoreDetail, ScorePart } from './api.ts';
import {
  checklist, type ChecklistInput, debtCheck, filingsCheck, practiceFund, practiceFundHref, practiceHref, practiceParams, priceCheck, profitCheck,
  promoterCheck, scoreCheck, sharesFor, sizeCheck, tally,
} from './checklist.ts';
import { crore } from './inr.ts';

const scorePart = (metric: string, value: number | null, median: number | null, over: Partial<ScorePart> = {}): ScorePart => ({
  metric, value, score: null, peer_score: null, absolute_score: null, weight: 0.15, points: null,
  label: { pe: 'P/E ratio', de: 'Debt to equity', roe: 'Return on equity', cagr: 'Revenue growth' }[metric] ?? metric,
  measures: '', verdict: 'fair', healthy_range: null, note: null,
  peers: median == null ? null : { group: 'IT Services companies', peers: 120, p25: null, median, p75: null, typical_range: null, better_than_pct: null, standing: null, text: null },
  stage_note: null, market_note: null, history_note: null, guardrail: null, ...over,
});

const score = (over: Partial<ScoreDetail> = {}): ScoreDetail => ({
  value: 60, verdict: 'Fair', coverage: 6, missing: [], coverage_note: null, stage: null, stage_text: null,
  breakdown: [scorePart('pe', 20, 24), scorePart('de', 0.1, 0.15)], ...over,
});

const fin = (profits: [number, number][], quarters: number[] = []): Financials => ({
  symbol: 'X', source: '', unit: '₹ crore', basis: '', kind: '', revenue_means: '',
  years: profits.map(([fiscal_year, net_profit]) => ({ fiscal_year, revenue: 1000, net_profit, margin_pct: null })),
  quarters: quarters.map((net_profit, i) => ({ period_end: `2026-0${i + 1}-30`, revenue: 250, net_profit, eps: null, margin_pct: null })),
  margin_history: null, reactions: [], reaction_note: null,
  metrics: { as_of: '2026-09-30', net_margin: null, revenue_cagr_3yr: null, roe: null, debt_equity: null },
});

const quarter = (quarter_end: string, promoter_pct: number | null): HolderQuarter => ({
  quarter_end, promoter_pct, public_pct: null, employee_trusts_pct: null, fii_pct: null, dii_pct: null, mutual_funds_pct: null,
  insurance_pct: null, small_retail_pct: null, government_pct: null,
});

const holders = (stakes: [string, number][], pledged: number | null = 0, over: Partial<Holders> = {}): Holders => ({
  symbol: 'X', source: '', quarters: stakes.map(([d, p]) => quarter(d, p)),
  pledge: pledged == null ? null : { as_of: '2026-11-01', pledged_pct_of_promoter: pledged, pledged_pct_of_total: null, all_pledges_pct_of_total: null },
  trend_note: null, pledge_warning: null, ...over,
});

const events = (counts: Record<string, number>): CompanyEvents => ({
  symbol: 'X', source: '', since: '2025-12-11', insiders_until: null, counts, announcements: [], insiders: null, insider_note: null,
});

const input = (over: Partial<ChecklistInput> = {}): ChecklistInput => ({
  stock: { symbol: 'INFY', market_cap: 490_000, pe: 20, de: 0.1, promoter: 60 },
  score: score(), fin: fin([[2024, 100], [2025, 120], [2026, 150]]), holders: holders([['2025-09-30', 60], ['2026-09-30', 60]]),
  events: events({}), lender: false, ...over,
});

test('crore formats like the rest of the site', () => {
  assert.equal(crore(38_821.4), '₹38,821 Cr');
  assert.equal(crore(457_693), '₹4.58 L Cr');
  assert.equal(crore(-6_985.9), '-₹6,986 Cr');
});

test('profit: three profitable years pass, and the growth is named', () => {
  const c = profitCheck(fin([[2023, 90], [2024, 100], [2025, 120], [2026, 150]]));
  assert.equal(c.status, 'pass');
  assert.match(c.reason, /each of the last 3 years, and it grew from ₹100 Cr to ₹150 Cr/);
  assert.equal(c.figure, 'FY24 ₹100 Cr · FY25 ₹120 Cr · FY26 ₹150 Cr');
});

test('profit: a loss in the latest year fails; a profit after two losses still fails', () => {
  assert.equal(profitCheck(fin([[2024, 100], [2025, 120], [2026, -10]])).status, 'fail');
  const c = profitCheck(fin([[2024, -31_238], [2025, -27_383], [2026, 34_551]]));
  assert.equal(c.status, 'fail');
  assert.match(c.reason, /lost money in FY24 and FY25/);
});

test('profit: one earlier loss, or losing quarters, is one to watch', () => {
  assert.equal(profitCheck(fin([[2024, -5], [2025, 120], [2026, 150]])).status, 'watch');
  const c = profitCheck(fin([[2024, 100], [2025, 120], [2026, 150]], [-40, -30, 10, -20]));
  assert.equal(c.status, 'watch');
  assert.match(c.figure, /last 4 quarters -₹80 Cr/);
});

test('profit: no yearly results means not available', () => {
  assert.equal(profitCheck(null).status, 'na');
  assert.equal(profitCheck(fin([])).status, 'na');
});

test('debt: skipped for lenders, banded by level and the sector median otherwise', () => {
  assert.equal(debtCheck(input({ lender: true })).status, 'na');
  assert.equal(debtCheck(input({ stock: { ...input().stock, de: null } })).status, 'na');
  assert.equal(debtCheck(input()).status, 'pass');
  const at = (de: number, median: number) =>
    debtCheck(input({ stock: { ...input().stock, de }, score: score({ breakdown: [scorePart('de', de, median)] }) })).status;
  assert.equal(at(0.8, 1.0), 'pass');
  assert.equal(at(0.8, 0.4), 'watch');
  assert.equal(at(1.6, 2.0), 'watch');
  assert.equal(at(2.4, 2.0), 'fail');
});

test('promoters: a high, steady, unpledged stake passes', () => {
  const c = promoterCheck(holders([['2025-09-30', 70], ['2026-03-31', 71], ['2026-09-30', 72]]), null);
  assert.equal(c.status, 'pass');
  assert.match(c.reason, /own 72%, up from 70% a year ago and have pledged none/);
  assert.equal(c.figure, 'Promoters 72% · a year ago 70% · pledged 0% of their stake');
});

test('promoters: pledges, a falling stake and a small stake are flagged, worst first', () => {
  const small = promoterCheck(holders([['2026-09-30', 60]], 5), null);
  assert.equal(small.status, 'pass');
  assert.match(small.reason, /with only 5% of it pledged/);
  assert.equal(promoterCheck(holders([['2026-09-30', 60]], 15), null).status, 'watch');
  assert.equal(promoterCheck(holders([['2026-09-30', 60]], 35), null).status, 'fail');
  assert.equal(promoterCheck(holders([['2025-09-30', 60], ['2026-09-30', 55]]), null).status, 'watch');
  const sold = promoterCheck(holders([['2025-09-30', 60], ['2026-09-30', 45]], 5), null);
  assert.equal(sold.status, 'fail');
  assert.match(sold.reason, /fell from 60% to 45%/);
  assert.equal(promoterCheck(holders([['2026-09-30', 16]]), null).status, 'watch');
  // The API's pledge note can be good news, so it is never read as a warning.
  assert.equal(promoterCheck(holders([['2026-09-30', 60]], 0, { pledge_note: 'Promoters haven\'t pledged any shares.' }), null).status, 'pass');
});

test('promoters: more of the stake tied up with lenders over a year is one to watch', () => {
  const h = holders([['2025-09-30', 60], ['2026-09-30', 60]], 0);
  h.quarters[0].promoter_encumbered_pct = 0;
  h.quarters[1].promoter_encumbered_pct = 12;
  const c = promoterCheck(h, null);
  assert.equal(c.status, 'watch');
  assert.match(c.reason, /0% → 12%/);
  h.quarters[1].promoter_encumbered_pct = 3;
  assert.equal(promoterCheck(h, null).status, 'pass');
});

test('promoters: no promoter group is not a failure; no data falls back to the stock figure', () => {
  assert.equal(promoterCheck(holders([['2026-09-30', 0.31]]), null).status, 'na');
  const c = promoterCheck(null, 55);
  assert.equal(c.status, 'pass');
  assert.equal(c.figure, 'Promoters 55%');
  assert.equal(promoterCheck(null, null).status, 'na');
});

test('filings: any red flag fails; legal filings are mentioned but pass', () => {
  assert.equal(filingsCheck(events({ warning: 2 })).status, 'fail');
  const c = filingsCheck(events({ legal: 3, results: 4 }));
  assert.equal(c.status, 'pass');
  assert.match(c.reason, /3 legal or regulatory filings are worth a skim/);
  assert.equal(filingsCheck(null).status, 'na');
});

test('price: P/E against the sector median', () => {
  const at = (pe: number | null, median = 24, over: Partial<ScorePart> = {}) =>
    priceCheck(input({ stock: { ...input().stock, pe }, score: score({ breakdown: [scorePart('pe', pe, median, over)] }) }));
  assert.equal(at(16).status, 'pass');
  assert.equal(at(29).status, 'pass');
  assert.equal(at(40).status, 'watch');
  assert.equal(at(60).status, 'fail');
  assert.equal(at(null).status, 'na');
  assert.equal(at(-5).status, 'na');
  const odd = at(3.5, 17.6, { verdict: 'unclear', note: 'A P/E this low usually comes from a one-off gain.' });
  assert.equal(odd.status, 'watch');
  assert.equal(odd.reason, 'A P/E this low usually comes from a one-off gain.');
});

test('size: bands by market cap', () => {
  assert.equal(sizeCheck(490_000).status, 'pass');
  assert.equal(sizeCheck(40_000).status, 'pass');
  assert.equal(sizeCheck(12_000).status, 'watch');
  assert.equal(sizeCheck(900).status, 'fail');
  assert.equal(sizeCheck(null).status, 'na');
});

test('score: bands and the weakest metrics', () => {
  assert.equal(scoreCheck(score({ value: 72 })).status, 'pass');
  const fair = scoreCheck(score({ breakdown: [scorePart('cagr', 3, 14, { verdict: 'weak', label: 'Revenue growth (3-yr CAGR)' }), scorePart('roe', 30, 12, { verdict: 'strong' })] }));
  assert.equal(fair.status, 'watch');
  assert.match(fair.reason, /Weakest: revenue growth \(3-yr CAGR\)\./);
  const weak = scoreCheck(score({ value: 41, breakdown: [scorePart('pe', 19, 9, { verdict: 'weak' }), scorePart('roe', 11, 13, { verdict: 'weak' })] }));
  assert.match(weak.reason, /Weakest: P\/E ratio and return on equity\./);
  assert.equal(scoreCheck(score({ value: 41 })).status, 'fail');
  assert.equal(scoreCheck(score({ value: null, coverage_note: 'Not enough data.' })).reason, 'Not enough data.');
});

test('the checklist has seven checks in order, and never tells anyone to buy or sell', () => {
  const cs = checklist(input());
  assert.deepEqual(cs.map(c => c.id), ['profit', 'debt', 'promoters', 'filings', 'price', 'size', 'score']);
  assert.deepEqual(tally(cs), { pass: 6, watch: 1, fail: 0, na: 0 });
  const bad = checklist(input({ lender: true, fin: fin([[2026, -50]]), events: events({ warning: 1 }), stock: { symbol: 'X', market_cap: 800, pe: null, de: null, promoter: null } }));
  const promoters = [promoterCheck(holders([['2025-09-30', 60], ['2026-09-30', 45]], 35), null), promoterCheck(holders([['2025-09-30', 60], ['2026-09-30', 56]], 15), null)];
  for (const c of [...cs, ...bad, ...promoters]) assert.doesNotMatch(`${c.question} ${c.reason}`, /\b(buy|sell)\b/i);
});

test('position: whole shares the per-stock amount buys', () => {
  assert.equal(sharesFor(10_000, 1214.2), 8);
  assert.equal(sharesFor(10_000, 25_000), 0);
  assert.equal(sharesFor(10_000, null), 0);
});

test('paper trading link round-trips the symbol and quantity', () => {
  assert.equal(practiceHref('m&m', 8), '/paper-trading?s=M%26M&q=8');
  assert.equal(practiceHref('INFY', 0), '/paper-trading?s=INFY');
  assert.deepEqual(practiceParams(new URLSearchParams('s=M%26M&q=8')), { symbol: 'M&M', qty: 8 });
  assert.deepEqual(practiceParams(new URLSearchParams('s=infy&q=-3')), { symbol: 'INFY', qty: null });
  assert.deepEqual(practiceParams(new URLSearchParams('s=INFY&q=1e3')), { symbol: 'INFY', qty: null });
  assert.equal(practiceParams(new URLSearchParams('s=<script>')), null);
  assert.equal(practiceParams(new URLSearchParams('')), null);
});

test('a link to practise a fund carries its code and nothing else', () => {
  assert.equal(practiceFundHref(120716), '/paper-trading?fund=120716');
  assert.equal(practiceFund(new URLSearchParams('fund=120716')), 120716);
  for (const bad of ['', 'fund=', 'fund=0', 'fund=-1', 'fund=1e3', 'fund=12345678', 's=INFY&q=8']) assert.equal(practiceFund(new URLSearchParams(bad)), null, bad);
});

test('a P/E left out because sources disagree isn\'t put down to a loss', () => {
  const stock = { symbol: 'LICI', market_cap: 259641, pe: null, de: null, promoter: 96.5 };
  const score = { breakdown: [] } as unknown as Parameters<typeof priceCheck>[0]['score'];
  assert.match(priceCheck({ stock: { ...stock, pe_from: 'unclear' }, score } as Parameters<typeof priceCheck>[0]).reason, /don.t agree/);
  assert.match(priceCheck({ stock: { ...stock, pe_from: 'loss' }, score } as Parameters<typeof priceCheck>[0]).reason, /without a profit/);
});

test('the price is set against the profit without a one-off gain', () => {
  const at = (over: Partial<ScorePart>) => priceCheck(input({ stock: { ...input().stock, pe: 10 }, score: score({ breakdown: [scorePart('pe', 10, 20, over)] }) }));
  const gain = { one_off: 'Without ₹60 crore of gains, there is less.', note: 'Without ₹60 crore of gains, there is less. The score leaves it out.' };
  assert.equal(at({}).status, 'pass');
  const dear = at({ ...gain, verdict: 'weak', without_one_off: [50, 45] });
  assert.equal(dear.status, 'fail');
  assert.match(dear.figure, /^P\/E 10 /); // as filed
  assert.match(dear.reason, /^A P\/E of 50, which is what it is without a one-off gain, is 2\.5 times/);
  assert.match(at({ ...gain, verdict: 'fair', without_one_off: [18, 16] }).reason, /^Without a one-off gain, you pay 18 times/);
  assert.deepEqual([at({ ...gain, verdict: 'weak', without_one_off: [0, 0] })].map(c => [c.status, c.reason]), [['watch', gain.one_off]]);
  assert.deepEqual([at({ ...gain, verdict: 'unclear', without_one_off: [0, 18] })].map(c => [c.status, c.reason]), [['watch', gain.note]]);
});

test('profit: old years and years with gaps aren’t called the last ones', () => {
  const late = profitCheck(fin([[2023, 100], [2024, 120]], [30, 30, 30, 30]));
  assert.equal(late.status, 'watch');
  assert.match(late.reason, /no full year after FY24/);
  const gaps = profitCheck(fin([[2018, 100], [2025, 120], [2026, 150]]));
  assert.doesNotMatch(gaps.reason, /each of the last/);
  assert.match(gaps.reason, /FY18, FY25 and FY26.*missing from the filings/);
});

test('profit: a year made by one quarter is one to look at', () => {
  const f = fin([[2024, 100], [2025, 120], [2026, 1000]]);
  f.quarters = [['2025-06-30', 30], ['2025-09-30', 900], ['2025-12-31', 40], ['2026-03-31', 30]].map(([period_end, net_profit]) => ({ period_end: String(period_end), revenue: 250, net_profit: Number(net_profit), eps: null, margin_pct: null }));
  const c = profitCheck(f);
  assert.equal(c.status, 'watch');
  assert.match(c.reason, /one quarter, to .*, made ₹900 Cr of the ₹1,000 Cr in FY26/);
});

test('debt: money the owners lost fails, and isn’t “not available”', () => {
  const c = debtCheck(input({ stock: { ...input().stock, de: null, used_up: '2026-09-30' } }));
  assert.equal(c.status, 'fail');
  assert.match(c.reason, /used up the money its owners put in/);
  const insurer = debtCheck(input({ lender: true, fin: { ...fin([[2026, 1]]), kind: 'insurance' } }));
  assert.equal(insurer.status, 'na');
  assert.doesNotMatch(insurer.reason, /bad loans/);
});

test('promoters: “none pledged” is never said while shares are tied up in another way', () => {
  const h = holders([['2025-09-30', 56], ['2026-09-30', 56]], 0);
  Object.assign(h.quarters[0], { promoter_encumbered_pct: 100 });
  Object.assign(h.quarters[1], { promoter_encumbered_pct: 100 });
  const c = promoterCheck(h, null);
  assert.equal(c.status, 'watch');
  assert.match(c.reason, /100% of the promoters' shares are pledged or tied up/);
  assert.doesNotMatch(c.reason + c.figure, /pledged none|pledged 0%/);
  Object.assign(h.quarters[0], { promoter_encumbered_pct: 4 });
  Object.assign(h.quarters[1], { promoter_encumbered_pct: 4 });
  const small = promoterCheck(h, null);
  assert.equal(small.status, 'pass');
  assert.match(small.reason, /4% of it pledged or tied up/);
});

test('price: a P/E nobody can work out isn’t put down to a loss', () => {
  const c = priceCheck(input({ stock: { ...input().stock, pe: null, pe_from: null } }));
  assert.doesNotMatch(c.reason, /without a profit/i);
  assert.equal(c.status, 'na');
});
