// node --test lib/companyWords.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { companyDescription, companyTitle, crore, enough, facts, measures, notFiled, parts, shortName, type CompanyFacts } from './companyWords.ts';

const quarter = (period_end: string, revenue: number, net_profit: number) => ({ period_end, revenue, net_profit, eps: null, margin_pct: null });
const holding = (quarter_end: string, promoter_pct: number, more = {}) => ({ quarter_end, promoter_pct, public_pct: null, employee_trusts_pct: null, fii_pct: 27.4, dii_pct: 42.9, mutual_funds_pct: null, insurance_pct: null, small_retail_pct: null, government_pct: null, ...more });
const peers = (better_than_pct: number | null, n = 131) => ({ group: 'IT Services companies', peers: n, p25: null, median: null, p75: null, typical_range: null, better_than_pct, standing: null, text: null });
const INFY: CompanyFacts = {
  symbol: 'INFY', name: 'Infosys Limited', sector: 'IT Services',
  results: {
    kind: 'company', basis: 'consolidated',
    quarters: [quarter('2025-09-30', 44490, 7364), quarter('2025-12-31', 45479, 6654), quarter('2026-03-31', 46402, 8501), quarter('2026-06-30', 48211, 7000), quarter('2026-09-30', 50000, 7800)],
    years: [{ fiscal_year: 2023, revenue: 146767, net_profit: 24095, margin_pct: 16.4 }, { fiscal_year: 2026, revenue: 178650, net_profit: 29440, margin_pct: 16.5 }],
    metrics: { as_of: '2026-09-30', net_margin: 16.24, revenue_cagr_3yr: 6.77, roe: 30.38, debt_equity: 0.086 },
  },
  holders: { quarters: [holding('2025-09-30', 13.9), holding('2026-09-30', 13.9)] },
  dividends: { ttm_per_share: 51, paid_years_in_a_row: 16, streak_since_data_start: true, data_from_fiscal_year: 2011, last_dividend: { ex_date: '2026-11-03', per_share: 26 } },
  measures: [{ metric: 'pe', value: 14.27, peers: peers(75) }, { metric: 'roe', value: 30.38, peers: peers(82) }, { metric: 'de', value: 0.086, peers: peers(40) }, { metric: 'cagr', value: -3.2, peers: peers(20, 3) }],
};
const said = (c: CompanyFacts, id: string) => parts(c).find(p => p.id === id)?.text.join(' ') ?? '';
const with_ = (over: Partial<NonNullable<CompanyFacts['results']>>): CompanyFacts => ({ ...INFY, results: { ...INFY.results!, ...over } });

test('a company in plain words, each figure with its date', () => {
  assert.match(said(INFY, 'profit'), /^Yes, in its last full year\. In the financial year 2025-26 it sold goods and services worth ₹1\.79 lakh crore, and ₹29,440 crore was left as profit: about ₹16 of every ₹100\./);
  assert.match(said(INFY, 'profit'), /Three years earlier, in 2022-23, the same two figures were ₹1\.47 lakh crore and ₹24,095 crore\./);
  assert.match(said(INFY, 'profit'), /three months to September 2026: a profit of ₹7,800 crore, against a profit of ₹7,364 crore in the same months a year before\./);
  assert.match(said(INFY, 'debt'), /₹8\.6 for every ₹100/);
  assert.match(said(INFY, 'owners'), /^On 30 September 2026 its promoters, the people or companies that control it, held 13\.9%\. Foreign funds held 27\.4%/);
  assert.match(said(INFY, 'dividends'), /^Yes: ₹51 a share over the past twelve months\. It has paid one every year since at least 2010-11\./);
  assert.equal(companyTitle(INFY), 'Infosys (INFY) share: profit, debt and owners explained');
  assert.equal(companyDescription(INFY), 'Infosys made a profit of ₹29,440 crore in 2025-26, has borrowed ₹8.6 for every ₹100 of its own and is 13.9% owned by its promoters. What each figure means, for people new to shares.');
});

test('a profit too small to print isn’t printed as ₹0', () => {
  assert.match(said(with_({ quarters: [quarter('2026-09-30', 0.1, 0.0001)] }), 'profit'), /September 2026: no profit or loss to speak of\./);
});

test('a loss is called a loss, and a year carried by one quarter is told', () => {
  const lost = with_({ years: [{ fiscal_year: 2026, revenue: 100, net_profit: -20, margin_pct: -20 }] });
  assert.match(said(lost, 'profit'), /^Not in its last full year\..* and lost ₹20 crore\./);
  assert.match(companyDescription(lost), /^Infosys lost ₹20 crore in 2025-26/);
  assert.equal(facts(lost)[0].label, 'Loss, 2025-26');
  const once = with_({
    years: [{ fiscal_year: 2026, revenue: 44872, net_profit: 34552, margin_pct: 77 }],
    quarters: [quarter('2025-06-30', 11000, -6600), quarter('2025-09-30', 11195, -5524), quarter('2025-12-31', 11323, -5286), quarter('2026-03-31', 11332, 51970)],
  });
  assert.match(said(once, 'profit'), /Without the quarter to March 2026 it would have lost money that year\./);
  assert.ok(!facts(once).some(f => /Profit/.test(f.label)) && !/profit of/.test(companyDescription(once)), 'too short a line to explain it');
  assert.doesNotMatch(said(INFY, 'profit'), /Without the quarter/);
});

test('lenders and insurers aren’t judged by their debt', () => {
  const bank = with_({ kind: 'bank' });
  assert.match(said(bank, 'debt'), /Borrowing is a bank’s business/);
  assert.match(said(bank, 'profit'), /it earned .* from interest/);
  assert.ok(!facts(bank).some(f => /Borrowed/.test(f.label)) && !/borrowed/.test(companyDescription(bank)));
  assert.match(said(with_({ kind: 'insurance' }), 'debt'), /insurer/);
  const unknown = with_({ metrics: { ...INFY.results!.metrics, debt_equity: null } });
  assert.match(said(unknown, 'debt'), /^We have no debt figure/);
  assert.doesNotMatch(companyTitle(unknown) + companyDescription(unknown), /debt|borrowed/);
});

test('owners: no promoter, a changed stake, pledged shares', () => {
  const owned = (...quarters: ReturnType<typeof holding>[]) => said({ ...INFY, holders: { quarters } }, 'owners');
  assert.match(owned(holding('2026-09-30', 0)), /^Nobody in particular: .* On 30 September 2026, foreign funds held 27\.4%/);
  assert.match(owned(holding('2025-09-30', 60), holding('2026-09-30', 52)), /A year before, the promoters held 60%\./);
  assert.match(owned(holding('2026-09-30', 52, { promoter_pledged_pct: 31.5 })), /pledged 31\.5% of their shares/);
  const position = { as_of: '2026-11-26', pledged_pct_of_promoter: 12, pledged_pct_of_total: 6, all_pledges_pct_of_total: 6 };
  assert.match(said({ ...INFY, holders: { quarters: [holding('2026-09-30', 52, { promoter_pledged_pct: 31.5 })], pledge: position } }, 'owners'), /pledged 12% of their shares/);
  assert.match(owned(holding('2026-09-30', 52, { promoter_pledged_pct: 0, promoter_encumbered_pct: 11.8 })), /11\.8% of the promoters’ shares are tied up/);
});

test('what we don’t have is left out, and too little keeps the page out of search', () => {
  const bare: CompanyFacts = { symbol: 'NEWCO', name: null, sector: null, results: null, holders: null, dividends: null, measures: [] };
  assert.deepEqual(parts(bare), []);
  assert.equal(enough(bare), false);
  assert.equal(enough(INFY), true);
  assert.equal(companyTitle(bare), 'NEWCO share on NSE');
  assert.match(companyDescription(bare), /We have little on this company yet/);
  assert.deepEqual(facts(bare), []);
});

test('nothing that moves with the share price is said', () => {
  const m = measures(INFY);
  assert.deepEqual(m.map(x => x.label), ['Return on equity', 'Debt to equity', 'Growth in sales']);
  assert.equal(m[0].place, 'Better than 82% of 131 IT Services companies');
  assert.equal(m[2].value, 'fell 3.2%');
  assert.equal(m[2].place, null); // three companies are no group to compare with
  assert.doesNotMatch(JSON.stringify([parts(INFY), m, facts(INFY), companyTitle(INFY), companyDescription(INFY)]), /14\.27|P\/E|yield|market value/i);
});

test('names and money as people say them', () => {
  assert.equal(shortName('Tata Consultancy Services Limited', 'TCS'), 'Tata Consultancy Services');
  assert.equal(shortName('ABB India Ltd.', 'ABB'), 'ABB India');
  assert.equal(shortName('Limited', 'X'), 'Limited');
  assert.equal(shortName(null, 'X'), 'X');
  assert.deepEqual([0.034, 3.4, 230.4, -20, 253856].map(crore), ['₹3.4 lakh', '₹3.4 crore', '₹230 crore', '₹20 crore', '₹2.54 lakh crore']);
});

test('figures that aren’t from filings are named, and only those', () => {
  const noted = (notes: Record<string, string>): CompanyFacts => ({ ...INFY, measures: INFY.measures.map(m => ({ ...m, source_note: notes[m.metric] ?? 'Worked out from the company’s own filings: …' })) });
  assert.equal(notFiled(INFY), '');
  assert.equal(notFiled(noted({ pe: 'From Yahoo Finance: …' })), ''); // the P/E isn't among these words
  assert.equal(notFiled(noted({ de: 'From Yahoo Finance, which counts …' })), 'Not from filings, but from Yahoo Finance: debt to equity.');
  assert.equal(notFiled(noted({ de: 'From Yahoo Finance, which counts …', cagr: 'From Yahoo Finance or Screener.in: …' })), 'Not from filings, but from Yahoo Finance or Screener.in: debt to equity and growth in sales.');
});

test('beside a figure that a one-off gain lifts stands what it is without it', () => {
  const part = (more: object) => measures({ ...INFY, measures: [{ metric: 'margin', value: 79.9, peers: peers(3), one_off: 'Without ₹59,718 crore…', ...more }] })[0];
  assert.deepEqual([part({ without_one_off: [-49.2, -49.2] }).value, part({ without_one_off: [-49.2, -49.2] }).place], ['₹79.9', 'Without a one-off gain it could be a loss of ₹49.2']);
  assert.equal(part({ without_one_off: null }).place, 'It may owe much to a one-off gain');
});

test('a year with a large exceptional gain in its profit says so', () => {
  const years = (exceptional: number | null) => ({ ...INFY, results: { ...INFY.results!, years: INFY.results!.years.map(y => ({ ...y, exceptional: y.fiscal_year === 2026 ? exceptional : null })) } });
  const said = (c: CompanyFacts) => parts(c)[0].text.join(' ');
  assert.match(said(years(17_888)), /That profit holds ₹17,888 crore of gains, before tax, that the company files as exceptional/);
  assert.doesNotMatch(said(years(-17_888)) + said(years(null)), /That profit holds/);
});

test('used-up owners’ money, a holding company, an old last year and a year made by one quarter', () => {
  const none = { ...INFY.results!.metrics, debt_equity: null };
  const spent = { ...with_({ metrics: none }), usedUp: '2026-09-30' };
  assert.match(said(spent, 'debt'), /losses have used up what its owners put in/);
  assert.ok(facts(spent).some(f => f.value === 'Used up by losses'));
  assert.match(companyDescription(spent), /has lost all the money its owners put in/);

  const holding_ = said(with_({ kind: 'finance', metrics: { ...none, debt_equity: 0 } }), 'debt');
  assert.match(holding_, /^Next to nothing to lenders.*Others mostly hold shares in other companies/);

  const old = with_({ years: [{ fiscal_year: 2024, revenue: 1000, net_profit: 50, margin_pct: 5 }] });
  assert.match(said(old, 'profit'), /^It was, in the last full year we have\. That is 2023-24/);
  assert.doesNotMatch(companyDescription(old), /profit of/);

  const big = with_({
    years: [{ fiscal_year: 2026, revenue: 300000, net_profit: 82391, margin_pct: 27 }],
    quarters: [quarter('2025-06-30', 75000, 3924), quarter('2025-09-30', 75000, 76170), quarter('2025-12-31', 75000, 1200), quarter('2026-03-31', 75000, 1097)],
  });
  assert.match(said(big, 'profit'), /^On paper, but one quarter made it\..*The quarter to September 2025 alone made ₹76,170 crore of that/);
});
