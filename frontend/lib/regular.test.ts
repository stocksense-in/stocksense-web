import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addFund, allChecks, emptyHoldings, type FundQuote, parse, rows, setPlan } from './checkup.ts';
import type { RegularPlan } from './funds';
import { commissions, gapSentence, measured, outcomes, planChoices, planningRate, planWords, yearCost } from './regular.ts';
import { taxRange } from './tax.ts';

const twin = (o: Partial<RegularPlan> = {}): RegularPlan =>
  ({ code: 122640, isin: null, nav: 80, nav_date: '2026-12-21', gap_1y: 0.63, gap_3y: 0.74, gap_5y: 0.85, ...o });
const quote = (code: number, name: string, regular: RegularPlan | null | undefined = twin()): FundQuote => ({
  code, name, amc: 'A', category: 'Flexi Cap', tracks: null, age_years: 12, min_investment: null, return_1y: null, return_3y: null, return_5y: null,
  rolling_3y_beat_pct: null, rolling_3y_periods: null, volatility: null, max_drawdown: null, group: 'Equity', nav: 100, nav_date: '2026-12-21', regular,
});
const funds = { 1: quote(1, 'Alpha Flexi Cap Fund'), 2: quote(2, 'Beta Fund', null) };

test('the gap is read over the longest period both plans have', () => {
  assert.deepEqual(measured(twin()), { gap: 0.85, years: 5 });
  assert.deepEqual(measured(twin({ gap_5y: null })), { gap: 0.74, years: 3 });
  assert.deepEqual(measured(twin({ gap_5y: null, gap_3y: null })), { gap: 0.63, years: 1 });
  assert.equal(measured(twin({ gap_5y: null, gap_3y: null, gap_1y: null })), null);
  assert.equal(measured(null), null);
  assert.equal(gapSentence(twin()), 'The regular plan of this fund earned 0.85% a year less over 5 years.');
  assert.equal(gapSentence(twin({ gap_5y: null, gap_3y: null })), 'The regular plan of this fund earned 0.63% less over the last year.');
  assert.match(gapSentence(twin({ gap_5y: 0 }))!, /about the same over 5 years/);
  assert.match(gapSentence(twin({ gap_5y: null, gap_3y: null, gap_1y: null }))!, /too new/);
  assert.equal(gapSentence(undefined), null);
});

test('what the difference comes to', () => {
  assert.equal(yearCost(1_000_000, 0.85), 8500);
  const once = outcomes({ lump: 100_000, years: 20, rate: 0.11, gap: 1 });
  assert.equal(Math.round(once.direct), Math.round(100_000 * 1.11 ** 20));
  assert.equal(Math.round(once.regular), Math.round(100_000 * 1.10 ** 20));
  assert.equal(once.put, 100_000);
  const sip = outcomes({ monthly: 1000, years: 1, rate: 0.12, gap: 0 });
  const byHand = Array.from({ length: 12 }, (_, k) => 1000 * 1.12 ** ((12 - k) / 12)).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sip.direct - byHand) < 1e-6 && sip.put === 12_000 && sip.less === 0);
  assert.equal(planningRate({ equity: 0.5, debt: 0.5, gold: 0 }, { equity: 0.11, debt: 0.07, gold: 0.08 }), 0.09);
});

test('search understands a fund as a statement prints it', () => {
  assert.deepEqual(planWords('HDFC Flexi Cap Fund - Regular Plan - Growth'), { words: 'HDFC Flexi Cap Fund', plan: 'regular' });
  assert.deepEqual(planWords('Tata Arbitrage Fund-Direct Plan-Growth'), { words: 'Tata Arbitrage Fund', plan: 'direct' });
  assert.deepEqual(planWords('JM Value Fund (Regular) - Growth Option'), { words: 'JM Value Fund', plan: 'regular' });
  assert.deepEqual(planWords('Franklin India Flexi Cap Fund - Growth'), { words: 'Franklin India Flexi Cap Fund', plan: null });
  assert.deepEqual(planWords('parag parikh'), { words: 'parag parikh', plan: null });
  assert.deepEqual(planWords('nippon india growth'), { words: 'nippon india growth', plan: null });
  assert.deepEqual(planWords('regular'), { words: '', plan: 'regular' });
  assert.deepEqual(planWords('nifty mid-cap'), { words: 'nifty mid-cap', plan: null });
});

test('each fund is offered in the plans it has', () => {
  const list = [funds[1], funds[2]];
  assert.deepEqual(planChoices(list).map(c => [c.fund.code, c.plan]), [[1, 'direct'], [1, 'regular'], [2, 'direct']]);
  assert.deepEqual(planChoices(list, 'regular').map(c => c.fund.code), [1]);
  // An answer from before regular plans were served
  const old = quote(3, 'Old');
  delete old.regular;
  assert.deepEqual(planChoices([old]).map(c => c.plan), ['direct']);
});

const own = (plan?: 'regular', units: number | null = 100, value: number | null = null) => ({ code: 1, name: 'Alpha Flexi Cap Fund', invested: 5000, units, value, ...(plan && { plan }) });

test('a regular plan is a holding of its own, at its own value', () => {
  let s = addFund(addFund(emptyHoldings(), own()), own('regular'));
  assert.equal(s.holdings.length, 2);
  const rs = rows(s, {}, funds);
  assert.deepEqual(rs.map(r => [r.label, r.value]), [['Alpha Flexi Cap Fund', 10_000], ['Alpha Flexi Cap Fund (Regular)', 8000]]);
  s = addFund(s, own('regular'));
  assert.deepEqual(s.holdings.map(h => h.kind === 'fund' && [h.plan, h.units]), [[undefined, 100], ['regular', 200]]);
  // Its own value isn't known: no value, rather than the direct plan's
  assert.equal(rows(s, {}, { 1: quote(1, 'Alpha Flexi Cap Fund', null) })[1].value, null);
});

test('saved lists: old ones are direct plans, and the plan is kept', () => {
  const old = '{"version":1,"holdings":[{"id":4,"kind":"fund","code":1,"name":"Alpha","invested":5000,"units":100,"value":null}],"cash":0,"nextId":5}';
  assert.deepEqual(parse(old)!.holdings, [{ id: 4, kind: 'fund', code: 1, name: 'Alpha', invested: 5000, units: 100, value: null }]);
  const s = addFund(addFund(emptyHoldings(), own()), own('regular'));
  assert.deepEqual(parse(JSON.stringify(s)), s);
  assert.equal('plan' in parse(old.replace('"id":4', '"plan":"other","id":4'))!.holdings[0], false);
});

test('which plan a holding is can be put right', () => {
  const s = addFund(emptyHoldings(), own());
  const r = setPlan(s, 1, 'regular');
  assert.deepEqual(r.holdings[0], { ...s.holdings[0], plan: 'regular' });
  assert.deepEqual(setPlan(r, 1, 'direct'), s);
  assert.equal(setPlan(s, 1, 'direct'), s);
  const both = addFund(s, own('regular'));
  assert.equal(setPlan(both, 1, 'regular'), both); // it is in the list already
});

test('what the regular plans held cost, and the finding it makes', () => {
  const s = addFund(addFund(addFund(emptyHoldings(), own()), own('regular')), { ...own('regular', null, 50_000), code: 2 });
  const rs = rows(s, {}, funds), cost = commissions(s, rs, funds);
  assert.deepEqual(cost, [{ id: 2, label: 'Alpha Flexi Cap Fund (Regular)', cost: 68 }]); // 8,000 at 0.85%; Beta has no gap to go by
  const none = { rows: rs, whole: 1, gaps: [], stocks: [], funds: [] };
  const f = allChecks({ ...none, regular: cost }).find(x => x.id === 'regular')!;
  assert.match(f.title, /^Your regular plan costs about ₹68 a year extra$/);
  assert.equal(f.holding, 2);
  assert.equal(allChecks({ ...none, regular: [] }).some(x => x.id === 'regular'), false);
  const free = { 1: quote(1, 'Alpha', twin({ gap_5y: 0.01 })) };
  assert.deepEqual(commissions(s, rows(s, {}, free), free), []);
});

test('tax on moving, held long and short', () => {
  assert.deepEqual(taxRange(200_000, 'equity', '2026-12-22'), { long: 9750, short: 41_600 }); // 75,000 × 12.5% and 2,00,000 × 20%, each with 4% cess
  assert.equal(taxRange(100_000, 'equity', '2026-12-22')!.long, 0);
  assert.equal(taxRange(200_000, 'debt', '2026-12-22'), null);
  assert.equal(taxRange(-5, 'equity', '2026-12-22'), null);
});
