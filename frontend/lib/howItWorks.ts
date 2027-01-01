// What "How it works" (/how-it-works) says about the score, the data and our own tests. The rules live in the backend:
// lib/howItWorks.test.ts reads them there and fails when this page would no longer be true. Pure.
import type { Health } from './api';
import type { MetricKey } from './types';

/** The six figures behind the score. `weight` is out of 100; `weak` and `strong` are where the words begin, and `lines` says where those come from. */
export const MEASURES: { key: MetricKey; name: string; weight: number; asks: string; from: string; weak: string; strong: string; lines: string }[] = [
  { key: 'pe', name: 'P/E ratio', weight: 20, asks: 'How many rupees people pay for one rupee of its yearly profit', from: 'Its own results and number of shares, at the exchange’s price',
    weak: 'Above 28 to 50', strong: '8 to 20, or less', lines: 'By kind of business: what companies of its kind had over ten years. Above 50 is weak for all' },
  { key: 'roe', name: 'Return on equity', weight: 20, asks: 'What it earns in a year on every ₹100 the owners have in it', from: 'Its own results',
    weak: 'Below 7%', strong: '15% or more', lines: 'Below what a bank deposit pays, and about twice that' },
  { key: 'margin', name: 'Net profit margin', weight: 20, asks: 'What it keeps from every ₹100 of sales', from: 'Its own results',
    weak: 'Below 2% to 17%', strong: '6% to 55%, or more', lines: 'By kind of business: what companies of its kind had over ten years. Below 2% is weak for all' },
  { key: 'de', name: 'Debt to equity', weight: 15, asks: 'What it owes for every rupee the owners have in it', from: 'Its own balance sheet, twice a year',
    weak: 'Above 1', strong: '0.5 or less', lines: 'Above 1 it owes more than its owners have in it. Lenders have 6 and 3, power and water companies 2 and 1; for banks it isn’t judged' },
  { key: 'cagr', name: 'Sales growth', weight: 15, asks: 'How fast sales grew each year over three years', from: 'Its own results',
    weak: 'Below 5%', strong: '15% or more', lines: 'Slower than prices usually rise, and fast enough to double in five years' },
  { key: 'promoter', name: 'Promoter holding', weight: 10, asks: 'How much of it the founders or controlling group own', from: 'Its own shareholding filing',
    weak: 'Below 25%', strong: '50% or more', lines: 'Too little to block a big decision alone, and enough to decide most votes' },
];

/** Out of 100. */
export const BANDS = { strong: 65, fair: 45 };
export const PEER_SHARE = 70;      // the rest comes from the fixed lines
export const LEAST_MEASURES = 4;
export const LEAST_PEERS = 10;
export const OLDEST_FILING_DAYS = 200;

/** `files`: the data files behind a row, whose dates the API reports. */
export interface Source { what: string; from: string; age: string; files?: string[] }

export const SOURCES: Source[] = [
  { what: 'Share prices and price charts', from: 'NSE’s end-of-day files. Yahoo Finance for the one-day chart, SENSEX and prices during trading hours.',
    age: 'Never live. Mostly the last day’s close; during trading hours, a price that can be minutes or hours old. Pages say which day a price is from.', files: ['charts.json'] },
  { what: 'Profit, sales, margins, P/E, return on equity', from: 'Results each company filed with NSE. Yahoo Finance where a filing is missing or can’t be used; Screener.in for some sales growth.',
    age: `Read once a week. A company has 45 days to file a quarter, and 60 for the last one of the year. Profit from filings over ${OLDEST_FILING_DAYS} days old isn’t used for these figures.`, files: ['earnings.json', 'financials.json'] },
  { what: 'Debt, market value, price to book, dividend yield', from: 'Debt from the balance sheet each company files, and market value from NSE’s price and the shares it has filed. Yahoo Finance where those can’t be used, and for price to book and dividend yield.',
    age: 'Read about once a day. Balance sheets come out twice a year, so the debt can be up to eight months old.' },
  { what: 'Who owns a company, and pledged shares', from: 'Shareholding patterns and pledges filed with NSE.',
    age: 'Read once a week. Companies file it every quarter.', files: ['holders.json', 'promoters.json'] },
  { what: 'Company news from filings, insider trades, big deals', from: 'NSE’s announcements and deal files, and disclosures under SEBI’s insider-trading rules.',
    age: 'Read every evening. An insider trade counts from the day it was disclosed, which is after the trade.', files: ['events.json', 'alerts.json'] },
  { what: 'Warnings: insolvency, NSE’s extra watch', from: 'The companies’ own filings, and NSE’s daily lists.',
    age: 'Read every evening. Lists over 5 days old aren’t used, and pages that suggest companies then say they couldn’t check.', files: ['insolvency.json', 'extra_watch.json'] },
  { what: 'Mutual fund values and returns', from: 'AMFI’s daily unit values (NAV). Returns, swings and comparisons are our own sums. For an ETF we set NSE’s closing price beside the unit value of the same day.',
    age: 'Read every evening, and usually a day or more behind share prices.', files: ['mf.json'] },
  { what: 'IPOs', from: 'Prospectuses on SEBI’s site, and NSE’s lists of open and past issues. What past IPOs did is our own sum, from the issue price and NSE’s end-of-day files.',
    age: 'Prospectuses are read every evening, and past IPOs counted again. Applications so far are asked for as you look, and kept for 5 minutes.', files: ['ipo_pipeline.json', 'ipo_record.json'] },
  { what: 'News headlines', from: 'Economic Times, Mint, Business Standard and Google News. We show the headline and a link, and sort them by words in the headline.',
    age: 'Up to about 15 minutes behind the source.' },
  { what: 'Interest rates, prices in the shops, factory output', from: 'The RBI’s rate from the Bank for International Settlements; MoSPI; the IMF and OECD through FRED.',
    age: 'Read once a week. Most are published monthly, for a month that is already over.', files: ['economy.json'] },
];

/** What a row says instead when the API serves nothing from Yahoo Finance or Screener.in (`Health.no_yahoo`). */
const OWN: Record<string, Partial<Source>> = {
  'Share prices and price charts': { from: 'NSE’s end-of-day files.', age: 'Never live: the last day’s close. Pages say which day a price is from.' },
  'Profit, sales, margins, P/E, return on equity': { from: 'Results each company filed with NSE. Where a filing is missing or can’t be used, there is no figure.' },
  'Debt, market value, price to book, dividend yield': { from: 'The balance sheet, number of shares and dividends each company filed, at NSE’s price. Where those can’t be used, there is no figure.' },
};

/** The table for the settings the API runs with: old prices on purpose (lib/pricesAsOf.ts), nothing from Yahoo, both or neither. */
export function sourcesFor(late: boolean, lagDays: number, noYahoo?: boolean): Source[] {
  const rows = noYahoo ? SOURCES.map(s => ({ ...s, ...OWN[s.what] })) : SOURCES;
  if (!late) return rows;
  return rows.map(s => s.what.startsWith('Share prices') ? { ...s, from: 'NSE’s end-of-day files.', age: `At least ${lagDays} days old, on purpose. Every price, chart, market value, P/E and score uses the same day.` }
    : s.what.startsWith('Profit') ? { ...s, age: `${s.age} The P/E sets the profit already filed on the day of the prices beside the price of that day.` }
    : s.what.startsWith('Debt') ? { ...s, what: 'Debt, market value, dividend yield',
      from: `Debt is from the balance sheet each company files${noYahoo ? '' : ', or from Yahoo Finance where that can’t be used'}. Market value is the number of shares times the price shown; dividend yield, the dividends of the year before that day.`,
      age: 'Market value and dividend yield are of the same day as the prices. The debt is from the company’s last balance sheet, so it can be up to eight months old.' } : s);
}

/** The day the oldest file behind a row runs to, or null when the API doesn't say. */
export function runsTo(files: string[] | undefined, health: Pick<Health, 'files'> | null | undefined): string | null {
  const days = (files ?? []).map(f => health?.files?.[f]);
  if (!days.length || days.some(d => !d || !/^\d{4}-\d{2}-\d{2}$/.test(d))) return null;
  return (days as string[]).sort()[0];
}

const WHOLE_MARKET = 1000; // fewer means the API is answering from its small spare copy

/** How many companies have a score today, or null when that isn't known. */
export function coverage(h: Pick<Health, 'stocks' | 'stale' | 'scored'> | null | undefined): { companies: number; scored: number; none: number } | null {
  const companies = h ? h.stocks - h.stale : 0;
  return h && companies >= WHOLE_MARKET && h.scored <= companies ? { companies, scored: h.scored, none: companies - h.scored } : null;
}

const REPO = 'https://github.com/stocksense-in/stocksense-web/blob/main/';

export interface Finding { id: string; asked: string; found: string; tone: 'no' | 'some' | 'yes'; answer: string; detail: string[]; study: string }

/** Our own tests. Numbers are copied from the study named; lib/howItWorks.test.ts checks that it exists and holds them. */
export const FINDINGS: Finding[] = [
  { id: 'score', asked: 'Does a high score mean the share will do well?', tone: 'no', found: 'We couldn’t show it',
    answer: 'Companies marked Strong didn’t clearly do better than those marked Weak, over one year or over three. So the score isn’t a forecast, and shouldn’t be used as one.',
    detail: [
      'We worked out past scores on 27 dates since 2012, using only what had been filed by then. Over one year Strong did 1.0 percentage points better than Weak on average, but the real gap could lie anywhere from 2.7 points worse to 4.8 better. Over three years it did 1.6 points worse, somewhere between 14.4 worse and 11.1 better.',
      'Companies that failed or were bought have left the exchange, and leaving them out can make shares look better than they were. So we ran the test again with 260 of them added. The answer stayed the same.',
      'It still isn’t a fair test by the rule we set beforehand. On those dates, about one tradable share in twenty has since left the exchange and still has no score. Count them all as Strong, and Strong did worse than Weak. Count them all as Weak, and it did better.',
      'Return on equity and debt, 35% of the score, weren’t on file for past years, so the test used the other four measures.',
      'After the test, on 26 December 2026, we redrew the fixed lines behind part of the points. The new score puts companies in nearly the same order as the old one. It hasn’t been tested on its own, and we don’t claim that it says more about returns.',
    ], study: 'ml/reports/score-track-record-2026-12.md' },
  { id: 'profile', asked: 'Do the companies in “Fits my profile” do better?', tone: 'no', found: 'We couldn’t show it',
    answer: 'None of the three sets of checks did clearly better than simply taking every company of the same size.',
    detail: ['Part of the checks, the limit on debt and the one on pledged shares, couldn’t be rebuilt for past years. The same gap applies: some companies that have left the exchange still have no score.'], study: 'ml/reports/score-track-record-2026-12.md' },
  { id: 'insiders', asked: 'Is it a good sign when promoters buy their own shares?', tone: 'some', found: 'A little, on average',
    answer: 'Those shares did about 7 points better over the next year than others their size. They lost money just as often: 45 in 100.',
    detail: ['Eighteen dates from December 2016 to June 2025, with about 232 such shares on each. The gain came from a few big winners, which someone holding two or three shares may well not own. Those were mostly good years for small companies. Selling by insiders showed nothing clear.'], study: 'ml/reports/insider-buying-2026-12.md' },
  { id: 'ipo', asked: 'Do red flags in a prospectus warn of a bad IPO?', tone: 'no', found: 'We couldn’t show it',
    answer: 'Six months after listing, IPOs with a flag hadn’t done clearly worse than those without it, for any flag we could judge. A flag is something to read about, not a prediction.',
    detail: ['436 IPOs from 2016 to 2026. All the flags together were barely better than a coin toss at picking out the weak ones. On the first day of trading alone, IPOs with court cases did end lower than the rest.'], study: 'ml/reports/ipo-flags-2026-11-29.md' },
  { id: 'news', asked: 'Do sectors react to world events the same way each time?', tone: 'some', found: 'Sometimes, for a few days',
    answer: 'After jumps in oil, the rupee or US markets, some sectors moved in a usual direction for a day or three. After news of conflict, there was little more than chance.',
    detail: ['Every event since 2012. The averages hide a wide spread, and the effect fades within two weeks.'], study: 'docs/event-study-2026-10.md' },
];

export const studyLink = (f: Pick<Finding, 'study'>): string => REPO + f.study;

/** What someone could reasonably expect here and won't find. */
export const GAPS: { what: string; why: string }[] = [
  { what: 'What a fund charges', why: 'The yearly cost, or expense ratio, isn’t shown for any fund. AMFI publishes it, but its terms ask for permission first. A fund’s returns here are already after its costs.' },
  { what: 'What a fund owns', why: 'We don’t have funds’ holdings. We can’t tell you which shares are inside, or whether two of your funds own the same ones.' },
  { what: 'Companies outside NSE’s main board', why: 'Shares listed only on BSE, and those on the exchanges’ boards for small companies (SME), have no page and no score. Some appear in the IPO lists.' },
  { what: 'A score for every company', why: 'Without enough figures there is no score, and no guess in its place. The page says what is missing.' },
  { what: 'Live prices', why: 'The price you pay will differ from the one you see here. Use your broker’s screen when you place an order.' },
  { what: 'What a company will do next', why: 'We don’t give target prices or forecasts. Nor can figures show whether the managers are honest or the product is about to be overtaken.' },
  { what: 'What suits you', why: 'We don’t know your income, your debts or your family, beyond what you type in. A registered adviser asks about all of it.' },
];

/** Mistakes that get through, by our own counts. */
export const MISTAKES: string[] = [
  'Companies make slips in their filings, such as a profit in lakh typed as crore. We correct one only when other filed figures prove it, and leave the figure out when we can’t tell.',
  'Where the figures we have for a company are far apart and we can’t tell which is right, we show none.',
  'Theme lists are built by rules from filings. Reading 80 entries by hand, we found 77 right, so expect about one in twenty-five to be wrong.',
  'Insolvency warnings come from the short text of filings, not the documents attached. We found no false one among 39, but one can come late.',
];
