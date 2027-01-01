// A company in plain words, written by fixed rules from what it filed: for the page a search or a shared link opens, its title,
// its description and its picture. No price, and nothing worked out from one (P/E, market value, dividend yield, the score):
// these words are kept for hours in a page's HTML, where the rule on delayed prices couldn't reach them (docs/decisions.md 47, 58).
// Pure, tested in lib/companyWords.test.ts.
import type { Dividends, Financials, Holders, ScorePart } from './api';
import { marginShown } from './pe.ts';
import { newestFullYear, oneQuarter, type OneQuarter } from './results.ts';

export interface CompanyFacts {
  symbol: string;
  name: string | null;
  sector: string | null;
  /** The balance sheet by which losses have used up the owners' money (StockOut.used_up). */ usedUp?: string | null;
  results: Pick<Financials, 'kind' | 'basis' | 'quarters' | 'years' | 'metrics'> | null;
  holders: (Pick<Holders, 'quarters'> & Partial<Pick<Holders, 'pledge'>>) | null;
  dividends: Pick<Dividends, 'ttm_per_share' | 'paid_years_in_a_row' | 'streak_since_data_start' | 'data_from_fiscal_year' | 'last_dividend'> | null;
  measures: Pick<ScorePart, 'metric' | 'value' | 'peers' | 'source_note' | 'one_off' | 'without_one_off'>[];
}

export interface Part { id: 'profit' | 'debt' | 'owners' | 'dividends'; title: string; text: string[] }
export interface Measure { label: string; value: string; means: string; place: string | null }

/** The name people use: without "Limited". */
export const shortName = (name: string | null, symbol: string): string => (name ?? '').replace(/[\s,]+(?:limited|ltd)\.?$/i, '').trim() || symbol;

const n = (v: number, digits = 0) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
/** From ₹ crore, in the words a newspaper uses. */
export function crore(v: number): string {
  const a = Math.abs(v);
  if (a >= 100_000) return `₹${n(a / 100_000, 2)} lakh crore`;
  if (a < 1) return `₹${n(a * 100, 1)} lakh`;
  return `₹${n(a, a < 100 ? 1 : 0)} crore`;
}
const pct = (v: number) => `${n(v, 1)}%`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const month = (iso: string) => day(iso).replace(/^\d+ /, '');
/** 2026 → "2025-26". */
export const year = (fy: number) => `${fy - 1}-${String(fy).slice(-2)}`;

/** The last financial year with both figures. */
export function lastYear(c: CompanyFacts): { fy: number; sales: number; profit: number } | null {
  const y = c.results?.years.filter(x => x.revenue !== null && x.revenue > 0 && x.net_profit !== null).at(-1);
  return y ? { fy: y.fiscal_year, sales: y.revenue!, profit: y.net_profit! } : null;
}
export const lastHolders = (c: CompanyFacts) => c.holders?.quarters.at(-1) ?? null;

/** The one quarter that made the last full year's profit, or most of it (lib/results.ts). Null when there is none. */
export function madeBy(c: CompanyFacts): OneQuarter | null {
  const y = lastYear(c);
  return y && c.results ? oneQuarter(c.results, y.fy) : null;
}
/** For a line too short to explain such a year, or one long past, which then says nothing of the profit. */
const plainYear = (c: CompanyFacts) => (madeBy(c) || behind(c) ? null : lastYear(c));
/** The newest full year there should be results for, when the last we have is older. */
function behind(c: CompanyFacts): number | null {
  const y = lastYear(c), newest = newestFullYear(c.results?.quarters ?? []);
  return y && newest !== null && y.fy < newest ? newest : null;
}

function profit(c: CompanyFacts): string[] {
  const y = lastYear(c), quarters = c.results?.quarters ?? [], out: string[] = [];
  const lender = c.results?.kind === 'bank' || c.results?.kind === 'finance';
  // What a lender earns, after paying its own savers and lenders; an insurer's total income; everyone else's sales.
  const took = lender ? 'earned' : c.results?.kind === 'insurance' ? 'took in' : 'sold goods and services worth';
  const from = lender ? ' from interest, after paying its own, and from fees and other income' : '';
  if (y) {
    const big = madeBy(c), late = behind(c);
    const yes = big ? 'On paper, but one quarter made it.' : late ? `It was, in the last full year we have. That is ${year(y.fy)}; later years are missing from the filings we can read.` : 'Yes, in its last full year.';
    const no = late ? `Not in the last full year we have. Later years than ${year(y.fy)} are missing from the filings we can read.` : 'Not in its last full year.';
    out.push(y.profit > 0
      ? `${yes} In the financial year ${year(y.fy)} it ${took} ${crore(y.sales)}${from}, and ${crore(y.profit)} was left as profit${y.profit < y.sales ? `: about ₹${n(100 * y.profit / y.sales, y.profit / y.sales < 0.1 ? 1 : 0)} of every ₹100` : ''}.`
      : y.profit < 0 ? `${no} In the financial year ${year(y.fy)} it ${took} ${crore(y.sales)}${from}, and lost ${crore(y.profit)}.`
        : `In the financial year ${year(y.fy)} it ${took} ${crore(y.sales)}${from}, and neither made nor lost money to speak of.`);
    if (big) {
      out.push(big.carried ? `Without the quarter to ${month(big.period_end)} it would have lost money that year. A single gain can do that, so read what it was.`
        : `The quarter to ${month(big.period_end)} alone made ${crore(big.amount)} of that. A single gain can do that, and may not come again, so read what it was.`);
    }
    // Large ones only: the API leaves the others out
    const once = c.results!.years.find(x => x.fiscal_year === y.fy)?.exceptional ?? 0;
    if (!big && y.profit > 0 && once > 0) out.push(`That profit holds ${crore(once)} of gains, before tax, that the company files as exceptional: outside its ordinary business, so they may not come again.`);
    const old = c.results!.years.find(x => x.fiscal_year === y.fy - 3);
    if (old?.revenue && old.net_profit !== null) out.push(`Three years earlier, in ${year(old.fiscal_year)}, the same two figures were ${crore(old.revenue)} and ${old.net_profit < 0 ? `a loss of ${crore(old.net_profit)}` : crore(old.net_profit)}.`);
  }
  const q = quarters.at(-1), before = q && quarters.find(x => x.period_end === `${Number(q.period_end.slice(0, 4)) - 1}${q.period_end.slice(4)}`);
  const made = (v: number) => (Math.abs(v) < 0.0005 ? 'no profit or loss to speak of' : v < 0 ? `a loss of ${crore(v)}` : `a profit of ${crore(v)}`);
  if (q && q.net_profit !== null) out.push(`Its latest results we have are for the three months to ${month(q.period_end)}: ${made(q.net_profit)}${before && before.net_profit !== null ? `, against ${made(before.net_profit)} in the same months a year before` : ''}.`);
  if (out.length) out.push('One quarter says little. Look at whether profit grows along with sales over several years, and whether the money really comes in.');
  return out;
}

function debt(c: CompanyFacts): string[] {
  const kind = c.results?.kind;
  if (c.usedUp) {
    return [`More than it can cover from its own money: by its balance sheet for ${month(c.usedUp)}, losses have used up what its owners put in, or nearly all of it. So it owes about as much as it owns, or more.`,
      'Such a company depends on its lenders, or on somebody putting in new money. New money usually means new shares, and then each old share is a smaller part of the company.'];
  }
  if (kind === 'bank') return ['Borrowing is a bank’s business: it takes money from some people and lends it to others. So the usual measure of debt says little here. Look instead at how many of its loans go bad, which its results and earnings calls speak of.'];
  if (kind === 'finance') {
    const de = c.results?.metrics.debt_equity;
    return [`${de == null ? '' : de < 0.05 ? 'Next to nothing to lenders, by the latest figure we have. ' : `About ₹${n(de * 100)} for every ₹100 that belongs to its owners. `}It files its results as a financial company. Some of these borrow in order to lend, so a high figure is normal for them; what matters then is how many of its loans go bad. Others mostly hold shares in other companies, and need little debt.`];
  }
  if (kind === 'insurance') return ['An insurer mostly owes its customers their future claims, not lenders. The usual measure of debt says little here.'];
  const de = c.results?.metrics.debt_equity;
  if (de == null) return c.results ? ['We have no debt figure for it that we can stand behind. Its annual report lists what it owes, under “borrowings”.'] : [];
  return [
    de < 0.005 ? 'Next to nothing to lenders, by the latest figure we have.' : `It owes lenders, and landlords for the leases it has signed, about ₹${n(de * 100, de < 0.1 ? 1 : 0)} for every ₹100 that belongs to its owners.`,
    'Interest has to be paid in bad years too, so a company with a lot of debt has less room for a mistake. How much is normal depends on the business: a power plant is built with loans, a software company rarely needs them.',
  ];
}

function owners(c: CompanyFacts): string[] {
  const h = lastHolders(c);
  if (!h || h.promoter_pct === null) return [];
  const on = `On ${day(h.quarter_end)}`, funds = h.fii_pct !== null && h.dii_pct !== null ? [h.fii_pct, h.dii_pct] : null;
  const rest = funds ? `Foreign funds held ${pct(funds[0])}, and Indian funds, insurers and banks ${pct(funds[1])}.` : '';
  const out = [h.promoter_pct > 0
    ? `${on} its promoters, the people or companies that control it, held ${pct(h.promoter_pct)}. ${rest}`.trim()
    : `Nobody in particular: it has no promoter, the word for a person or company in control. ${rest ? `${on}, ${rest[0].toLowerCase()}${rest.slice(1)}` : ''}`.trim()];
  const old = c.holders!.quarters.find(q => q.quarter_end === `${Number(h.quarter_end.slice(0, 4)) - 1}${h.quarter_end.slice(4)}`);
  if (h.promoter_pct > 0 && old && old.promoter_pct !== null) {
    const change = h.promoter_pct - old.promoter_pct;
    out.push(Math.abs(change) < 0.5 ? 'That has hardly changed in a year.' : `A year before, the promoters held ${pct(old.promoter_pct)}.`);
  }
  // The API leaves the pledge position out once a later filing says how much is pledged, so every page gives one figure.
  const pledged = c.holders!.pledge?.pledged_pct_of_promoter ?? h.promoter_pledged_pct ?? 0;
  if ((h.government_pct ?? 0) >= 5) out.push(`The government held ${pct(h.government_pct!)}${h.promoter_pct > 0 ? ' besides' : ''}.`);
  if (pledged >= 1) out.push(`The promoters have pledged ${pct(pledged)} of their shares for loans. If the price falls far enough, the lender can sell those shares.`);
  else if ((h.promoter_encumbered_pct ?? 0) >= 1) out.push(`${pct(h.promoter_encumbered_pct!)} of the promoters’ shares are tied up, for example as security for a loan.`);
  if (h.promoter_pct > 0) out.push('Promoters who own a good part of a company lose money along with you when it does badly. A stake that keeps falling is worth asking about.');
  return out;
}

function dividends(c: CompanyFacts): string[] {
  const d = c.dividends;
  if (!d) return [];
  const paid = d.ttm_per_share > 0;
  const long = d.paid_years_in_a_row >= 3 ? ` It has paid one ${d.streak_since_data_start && d.data_from_fiscal_year ? `every year since at least ${year(d.data_from_fiscal_year)}` : `${d.paid_years_in_a_row} years in a row`}.` : '';
  return [
    paid ? `Yes: ₹${n(d.ttm_per_share, 2)} a share over the past twelve months.${long}`
      : `Not in the past twelve months.${d.last_dividend ? ` The last one was in ${month(d.last_dividend.ex_date)}.` : ''}`,
    'A dividend is a part of the profit paid out in cash. A company that pays none may be putting the money into growing, or may have none to spare. The two are very different.',
  ];
}

/** The four questions a beginner can ask, each answered from filings. A question we can't answer is left out. */
export function parts(c: CompanyFacts): Part[] {
  const all: Part[] = [
    { id: 'profit', title: 'Is it profitable?', text: profit(c) },
    { id: 'debt', title: 'What does it owe?', text: debt(c) },
    { id: 'owners', title: 'Who owns it?', text: owners(c) },
    { id: 'dividends', title: 'Does it pay a dividend?', text: dividends(c) },
  ];
  return all.filter(p => p.text.length);
}

const MEASURES: Record<string, { label: string; means: string; show: (v: number) => string }> = {
  roe: { label: 'Return on equity', means: 'A year’s profit on every ₹100 of the owners’ money', show: pct },
  de: { label: 'Debt to equity', means: 'Borrowed for every rupee of the owners’ money', show: v => `₹${n(v, 2)}` },
  margin: { label: 'Net profit margin', means: 'Kept as profit from every ₹100 of sales', show: v => (v < -100 ? marginShown(v, pct) : v < 0 ? `a loss of ₹${n(-v, 1)}` : `₹${n(v, 1)}`) },
  promoter: { label: 'Promoter holding', means: 'The part owned by those in control', show: pct },
  cagr: { label: 'Growth in sales', means: 'A year, over three years', show: v => (v < 0 ? `fell ${pct(-v)}` : pct(v)) },
};

/** The score's measures that don't move with the share price, each beside similar companies. P/E, the sixth, is left to the page itself. */
export function measures(c: CompanyFacts): Measure[] {
  return c.measures.flatMap(m => {
    const w = MEASURES[m.metric];
    if (!w || m.value === null || (m.metric === 'promoter' && m.value <= 0)) return [];
    const p = m.peers, least = m.one_off ? m.without_one_off?.[0] : undefined;
    // Its place among others is the place without the gain, which beside the filed figure would puzzle
    if (m.one_off) return [{ label: w.label, means: w.means, value: w.show(m.value), place: least == null ? 'It may owe much to a one-off gain' : `Without a one-off gain it could be ${m.metric === 'roe' && least < 0 ? `a loss of ${pct(-least)}` : w.show(least)}` }];
    return [{ label: w.label, means: w.means, value: w.show(m.value), place: p && p.better_than_pct !== null && p.peers >= 5 ? `Better than ${p.better_than_pct}% of ${n(p.peers)} ${p.group}` : null }];
  });
}

/** Names the figures that aren't from the company's filings, by what the API says of each. Empty when all of them are. */
export function notFiled(c: CompanyFacts): string {
  const from = c.measures.filter(m => m.value !== null && MEASURES[m.metric] && m.source_note?.startsWith('From Yahoo Finance'));
  if (!from.length) return '';
  const names = list(from.map(m => MEASURES[m.metric].label.toLowerCase()));
  return `Not from filings, but from Yahoo Finance${from.some(m => m.source_note!.includes('Screener.in')) ? ' or Screener.in' : ''}: ${names}.`;
}

/** Whether a page about it has something to say to somebody who searched. The API's /addresses gives the sitemap the same answer. */
export const enough = (c: CompanyFacts): boolean => !!c.results && c.results.quarters.length >= 4;

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function companyTitle(c: CompanyFacts): string {
  const have = new Set(parts(c).map(p => p.id));
  const about = [have.has('profit') && 'profit', have.has('debt') && (c.usedUp || c.results?.metrics.debt_equity != null) && 'debt', have.has('owners') && 'owners', have.has('dividends') && 'dividends'].filter(x => typeof x === 'string').slice(0, 3);
  const name = shortName(c.name, c.symbol);
  return `${name}${name.toUpperCase() === c.symbol ? '' : ` (${c.symbol})`} share${about.length ? `: ${list(about)} explained` : ' on NSE'}`;
}

/** Two or three facts, one line each, for the picture of a shared link. */
export function facts(c: CompanyFacts): { label: string; value: string }[] {
  const y = plainYear(c), h = lastHolders(c), de = c.results?.kind === 'company' ? c.results.metrics.debt_equity : null, out: { label: string; value: string }[] = [];
  if (y) out.push({ label: `${y.profit < 0 ? 'Loss' : 'Profit'}, ${year(y.fy)}`, value: crore(y.profit) });
  if (c.usedUp) out.push({ label: 'The owners’ money', value: 'Used up by losses' });
  else if (de != null) out.push({ label: 'Borrowed for every ₹100 of its own', value: de < 0.005 ? 'Next to nothing' : `₹${n(de * 100, de < 0.1 ? 1 : 0)}` });
  if (h?.promoter_pct != null) out.push({ label: 'Owned by promoters', value: h.promoter_pct > 0 ? pct(h.promoter_pct) : 'It has none' });
  return out;
}

export function companyDescription(c: CompanyFacts): string {
  const name = shortName(c.name, c.symbol), y = plainYear(c), h = lastHolders(c), de = c.results?.kind === 'company' ? c.results.metrics.debt_equity : null;
  const said = [
    y && `${y.profit < 0 ? 'lost' : 'made a profit of'} ${crore(y.profit)} in ${year(y.fy)}`,
    c.usedUp ? 'has lost all the money its owners put in, or nearly all' : de != null && `has ${de < 0.005 ? 'almost no debt' : `borrowed ₹${n(de * 100, de < 0.1 ? 1 : 0)} for every ₹100 of its own`}`,
    h?.promoter_pct != null && (h.promoter_pct > 0 ? `is ${pct(h.promoter_pct)} owned by its promoters` : 'has no promoter in control'),
  ].filter((x): x is string => !!x);
  return said.length ? `${name} ${list(said)}. What each figure means, for people new to shares.` : `What ${name} has filed with NSE, and how to read it, for people new to shares. We have little on this company yet.`;
}
