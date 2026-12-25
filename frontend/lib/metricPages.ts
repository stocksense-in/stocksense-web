// The words on each metric's own page (/learn/pe-ratio): the question people type, a sum in small round numbers, when the
// number misleads, and what to read beside it. The figures "usual" is made of come from the API (GET /learn/metrics/pe).
// A P/E holds a share price, so nothing here gives a real one. Pure, tested in lib/metricPages.test.ts.
import type { SectorSpread, UsualMetric } from './api';
import type { CompanyTab } from './company';
import type { LinkedLesson } from './lessonNames';
import type { MetricKey } from './types';

export interface MetricPage {
  /** Its name in a trail or a list. */
  name: string;
  /** What people type, and the page's title. */
  title: string;
  /** What it is, in one plain sentence. */
  what: string;
  /** For search results, before the API's figures are added. */
  short: string;
  /** The honest answer to the title. */
  answer: string;
  sum: { lines: { label: string; value: string }[]; result: { label: string; value: string }; then: string };
  /** What the middle and the range leave out, if anything. */
  counted?: string;
  misleads: { title: string; text: string }[];
  beside: { k: MetricKey; text: string }[];
  seen: { tab: CompanyTab; text: string };
  lesson: LinkedLesson;
}

/** A P/E moves with the share price every day. The pages the server draws are kept for hours, where the switch for prices 30
 *  days old couldn't reach one (docs/decisions.md 47 and 58), so its usual values are asked for by the browser, never written in. */
export const movesWithPrices = (k: MetricKey): boolean => k === 'pe';

export const METRIC_PAGES: Record<MetricKey, MetricPage> = {
  pe: {
    name: 'P/E ratio',
    title: 'What is a good P/E ratio?',
    what: 'The price of one share divided by the profit the company makes on that share in a year: what you pay for each ₹1 of yearly profit.',
    short: 'What a P/E ratio is, worked out with small numbers, what is usual for each kind of business in India, and when a low P/E is a trap.',
    answer: 'No single P/E is good. A fair one depends on the kind of business and on how fast its profit grows. So read it beside companies of the same kind, and ask why it is higher or lower than theirs.',
    sum: {
      lines: [{ label: 'Price of one share', value: '₹200' }, { label: 'Profit on that share in a year', value: '₹10' }],
      result: { label: 'P/E: ₹200 ÷ ₹10', value: '20' },
      then: 'You pay ₹20 for each ₹1 of a year’s profit, so ₹100 of these shares stands for ₹5 of profit. At a P/E of 50 it would stand for only ₹2, and that profit would have to grow 20% a year for five years to become ₹5.',
    },
    misleads: [
      { title: 'Profits are at their peak', text: 'Steel, cement and car makers earn a lot in good years and little in bad ones. Say a ₹200 share earned ₹20 in a boom: its P/E is 10, and it looks cheap. If an ordinary year brings ₹5, the same price is 40 times that.' },
      { title: 'A gain that won’t come again', text: 'Selling land or a business lifts the profit of one year. The P/E drops for that year, and jumps back when the gain is no longer counted.' },
      { title: 'Hardly any profit', text: 'After a loss there is no P/E at all. A company that only just made a profit can show a P/E of several hundred. That says the profit is tiny, not that buyers are excited.' },
      { title: 'Two sites, two P/Es', text: 'Some divide by the last four quarters, some by the last full year, and some by the parent company’s profit without the companies it owns. Ours uses the last four quarters. Compare P/Es only from one place.' },
    ],
    beside: [
      { k: 'cagr', text: 'A high P/E is a bet on growth. See whether the company is growing.' },
      { k: 'de', text: 'A P/E doesn’t show loans. Of two companies with the same P/E, one may owe far more.' },
      { k: 'roe', text: 'A low P/E with a poor return on equity may simply be a weak business.' },
    ],
    seen: { tab: 'score', text: 'It is near the top of every company’s page, and under Score breakdown beside others of its kind.' },
    lesson: 'reading',
  },
  roe: {
    name: 'Return on equity',
    title: 'What is a good return on equity (ROE)?',
    what: 'The profit a company makes in a year on each ₹100 that belongs to its owners: the money they put in, and the profit it has kept.',
    short: 'What return on equity (ROE) is, worked out with small numbers, what is usual for each kind of business in India, and how loans can flatter it.',
    answer: 'Higher is better when it lasts for years and wasn’t bought with loans. People often quote 15% as a rule. Look below at what companies of each kind really earn before you hold one to it.',
    sum: {
      lines: [{ label: 'The owners’ money in the company', value: '₹500 crore' }, { label: 'Profit in a year, after tax', value: '₹60 crore' }],
      result: { label: 'ROE: ₹60 crore ÷ ₹500 crore', value: '12%' },
      then: 'The company makes ₹12 in a year on each ₹100 of its owners’ money. You don’t earn 12% by buying the share: you pay the market’s price for it, and that is rarely the ₹100 in the books.',
    },
    misleads: [
      { title: 'Loans can lift it', text: 'Two shops each use ₹100 and make ₹10 on it before interest. One has only its own money: ROE 10%. The other has ₹20 of its own and ₹80 borrowed at 8%. After ₹6.40 of interest it keeps ₹3.60, which is 18% of ₹20. In a year that brings only ₹5, the first earns 5% and the second makes a loss.' },
      { title: 'So can losses', text: 'Losses eat up the owners’ money. If ₹100 shrinks to ₹20 and the company then makes ₹4, its ROE is 20%. The base got smaller; the business didn’t get better.' },
      { title: 'One very good year', text: 'Where profits swing, as in metals or chemicals, a peak year shows an ROE the company won’t repeat. Several years say more than one.' },
      { title: 'Banks and other lenders', text: 'They work mostly with other people’s money, and the RBI sets how much of their own they must keep. Compare a bank only with banks.' },
    ],
    beside: [
      { k: 'de', text: 'If ROE is high and debt is too, the loans may be doing the work.' },
      { k: 'margin', text: 'It shows whether the profit comes from keeping more of each sale.' },
      { k: 'cagr', text: 'A high ROE is worth most to a company that can put its profit back into growing.' },
    ],
    seen: { tab: 'score', text: 'On a company’s page it is under Score breakdown, beside others of its kind.' },
    lesson: 'reading',
  },
  de: {
    name: 'Debt to equity',
    title: 'What is a good debt to equity ratio?',
    what: 'What a company has borrowed for each ₹1 that belongs to its owners.',
    short: 'What debt to equity is, worked out with small numbers, how much companies of each kind usually owe in India, and when the ratio misleads.',
    answer: 'Lower is safer, because interest is due in bad years too. Having no loans isn’t a prize in itself, though: a business with steady sales can carry more than one whose sales swing. For a bank the number means little, because borrowing is how it works.',
    sum: {
      lines: [{ label: 'Loans', value: '₹40 crore' }, { label: 'The owners’ money in the company', value: '₹80 crore' }],
      result: { label: 'Debt to equity: ₹40 crore ÷ ₹80 crore', value: '0.5' },
      then: 'It owes 50 paise for each ₹1 of its owners’ money. At 10% interest that costs ₹4 crore a year, whether or not the company makes a profit.',
    },
    counted: 'Banks aren’t counted: we show no debt to equity for them. Lenders that aren’t banks (NBFCs) are, and borrowing is their business too.',
    misleads: [
      { title: 'Rent counted as debt', text: 'An airline or a chain of shops signs leases for years ahead, and what it still owes on them counts as debt. At the end of September 2026 IndiGo owed about ₹17 for each ₹1 of its owners’ money. Without the leases it would have been under 50 paise.' },
      { title: 'The base shrank', text: 'A company with ₹50 of loans and ₹100 of its owners’ money is at 0.5. If it loses ₹75, it is at 2 without a rupee of new loans.' },
      { title: 'The size of the debt, not the strain', text: 'Two companies can both be at 1. One makes ten times what its interest costs, and the other only just covers it. The ratio can’t tell them apart.' },
      { title: 'Loans that aren’t the company’s', text: 'Promoters can borrow against their own shares. That is never in this number, but lenders can sell those shares if the price falls. The Holders tab of a company’s page shows such pledges.' },
    ],
    beside: [
      { k: 'margin', text: 'Interest is paid before there is a profit. A thin margin leaves little room for it.' },
      { k: 'roe', text: 'Loans lift it in good years and sink it in bad ones.' },
      { k: 'promoter', text: 'Look there for shares the promoters have pledged for loans of their own.' },
    ],
    seen: { tab: 'score', text: 'On a company’s page it is under Score breakdown, beside others of its kind.' },
    lesson: 'reading',
  },
  margin: {
    name: 'Net profit margin',
    title: 'What is a good net profit margin?',
    what: 'What a company has left of each ₹100 of sales after every cost, interest and tax.',
    short: 'What net profit margin is, worked out with small numbers, what companies of each kind usually keep in India, and when a thin margin is fine.',
    answer: 'It depends on the business. A supermarket can live well on a thin margin, because it sells its stock many times a year. A software company has no stock to buy and usually keeps more. Compare a company with its own kind, and with its own past years.',
    sum: {
      lines: [{ label: 'Sales in a year', value: '₹1,000 crore' }, { label: 'Materials, wages and other running costs', value: '₹880 crore' }, { label: 'Interest', value: '₹20 crore' }, { label: 'Tax', value: '₹25 crore' }, { label: 'Profit left', value: '₹75 crore' }],
      result: { label: 'Net margin: ₹75 crore ÷ ₹1,000 crore', value: '7.5%' },
      then: 'It keeps ₹7.50 of each ₹100 it sells for. If its running costs rise by only 3% and it can’t raise its prices, its profit falls by about a quarter.',
    },
    counted: 'For banks and other lenders, sales here means the interest they keep after paying their own, plus other income. That makes their margins look high beside a factory’s.',
    misleads: [
      { title: 'A gain that isn’t from selling', text: 'In the year to September 2026 Hindustan Unilever’s margin was about 22% with the gain from separating its ice cream business, and about 15.5% without it. The second says what it keeps of its sales.' },
      { title: 'Thin isn’t poor', text: 'One shop keeps ₹4 of each ₹100, and sells ₹500 of goods in a year for every ₹100 put into it. That makes ₹20. Another keeps ₹15 of each ₹100 but sells only ₹100: ₹15.' },
      { title: 'Costs that move first', text: 'When crude oil or steel gets dearer, a company’s costs rise at once and its own prices months later. One squeezed quarter needn’t mean a weaker business.' },
      { title: 'Lenders count differently', text: 'A bank’s margin and a factory’s are worked out on different kinds of sales, so setting one beside the other says nothing.' },
    ],
    beside: [
      { k: 'cagr', text: 'Sales that grow while the margin shrinks may have been bought with discounts.' },
      { k: 'roe', text: 'It shows whether a thin margin still earns enough on the money put in.' },
      { k: 'de', text: 'Interest comes out before this number, so heavy loans thin it.' },
    ],
    seen: { tab: 'financials', text: 'On a company’s page, Financials shows how its margin has moved, and Score breakdown sets it beside others of its kind.' },
    lesson: 'results',
  },
  promoter: {
    name: 'Promoter holding',
    title: 'What is a good promoter holding?',
    what: 'The part of a company that belongs to its promoters: the founders, their family, or a parent company or government that controls it.',
    short: 'What promoter holding means, worked out with small numbers, how much promoters of Indian companies usually own, and when a high or falling stake misleads.',
    answer: 'There is no good level. A large stake means the people in charge gain and lose along with you. It also means nobody can outvote them. Whether the stake is shrinking, and whether its shares are pledged, says more than its size.',
    sum: {
      lines: [{ label: 'All the company’s shares', value: '10 crore' }, { label: 'Shares its promoters hold', value: '6 crore' }],
      result: { label: 'Promoter holding: 6 crore ÷ 10 crore', value: '60%' },
      then: 'The other 40% belongs to mutual funds, foreign investors and people like you. In filings all of them together are “the public”.',
    },
    counted: 'Companies without a promoter aren’t counted.',
    misleads: [
      { title: 'No promoter at all', text: 'ITC, Larsen & Toubro, HDFC Bank and ICICI Bank have none. Professional managers run them for a great many owners. That isn’t a weakness.' },
      { title: 'Why so many stop at 75%', text: 'SEBI wants at least 25% of a listed company in public hands. A promoter at 75% has usually reached that limit, not chosen it. Newly listed and some government companies get more time.' },
      { title: 'Pledged shares', text: 'Promoters can hold 60% and have given most of it to lenders as security. If the price falls, the lenders can sell, which pushes it down further.' },
      { title: 'A smaller part without a sale', text: 'Promoters hold 60 of 100 shares: 60%. The company then issues 20 new ones to a fund. Now they hold 60 of 120, which is 50%, and they haven’t sold any.' },
    ],
    beside: [
      { k: 'de', text: 'Promoters whose company is short of money may pledge or sell their own shares.' },
      { k: 'roe', text: 'A large stake says who owns the company. This says how well it uses their money.' },
      { k: 'cagr', text: 'New shares shrink everyone’s part. See whether that money brought growth.' },
    ],
    seen: { tab: 'holders', text: 'On a company’s page, Holders shows the promoters’ stake quarter by quarter, with any pledged shares.' },
    lesson: 'reading',
  },
  cagr: {
    name: 'Revenue growth',
    title: 'What is good revenue growth?',
    what: 'How much a company’s sales have grown in a year, on average over the last three years. It is also called the three-year CAGR.',
    short: 'What revenue growth (three-year CAGR) means, worked out with small numbers, what is usual for each kind of business in India, and when it flatters.',
    answer: 'Growth that lasts, beats the rise in prices, and doesn’t cost the company its margin. If prices rise 5% a year and sales grow 5%, the company is probably selling no more than it did before.',
    sum: {
      lines: [{ label: 'Sales three years ago', value: '₹100 crore' }, { label: 'Sales in the last year', value: '₹133 crore' }],
      result: { label: 'Growth a year', value: '10%' },
      then: '₹100 crore became ₹110 crore, then ₹121 crore, then ₹133 crore. That is 10% a year and not 11%, because each year grows from the one before it.',
    },
    misleads: [
      { title: 'A bad year to start from', text: 'Sales fell from ₹100 crore to ₹60 crore, and three years later they were ₹100 crore again. That counts as 19% a year, for a company that is only back where it was.' },
      { title: 'Bought, not grown', text: 'HDFC Bank’s yearly growth to March 2026 comes to about 35%. Its merger with HDFC Ltd in July 2023 is inside that, and its sales about doubled in that one year.' },
      { title: 'Dearer, not more', text: 'When metals or oil get dearer, their sellers’ sales rise in rupees without one more tonne leaving the gate. They fall again when prices do.' },
      { title: 'Growth that costs too much', text: 'Discounts, loans and purchases can all buy sales. If the margin falls or debt climbs along the way, the owners may be no better off.' },
    ],
    beside: [
      { k: 'margin', text: 'Growth helps the owners only if the company keeps something of each sale.' },
      { k: 'de', text: 'It shows whether the growth was paid for with loans.' },
      { k: 'pe', text: 'Buyers often pay for growth in advance. It shows how much.' },
    ],
    seen: { tab: 'financials', text: 'On a company’s page, Financials shows its sales year by year, and Score breakdown sets the growth beside others of its kind.' },
    lesson: 'results',
  },
};

/** What a kind of business holds, where its name doesn't say. */
export const KIND_WORDS: Record<string, string> = {
  consumer: 'Clothes, hotels, home goods, schools', fmcg: 'Food, drink and everyday goods', nbfc: 'Lenders that aren’t banks',
  finance: 'Brokers, fund houses, insurers', industrial: 'Engineering, machines, building work', newage: 'Internet companies',
  utilities: 'Power and gas supply', energy: 'Oil, gas, coal, solar', telecom: 'Phone networks, TV, film, print', materials: 'Chemicals, steel, cement, paper',
};

const percent = (k: MetricKey): boolean => k !== 'pe' && k !== 'de';
/** A figure for a sentence or a range: "17%", "0.7", "21". Its exact decimals say nothing about what is usual. */
export function round(k: MetricKey, v: number): string {
  const n = Number(v.toFixed(k === 'de' ? 1 : 0)) || 0; // no "-0"
  return `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-IN')}${percent(k) ? '%' : ''}`;
}
/** For a column of figures, all with as many decimals: "13.0%", "0.28". */
export function exact(k: MetricKey, v: number): string {
  const s = Math.abs(v).toFixed(k === 'de' ? 2 : 1);
  return `${v < 0 && Number(s) ? '−' : ''}${s}${percent(k) ? '%' : ''}`;
}
/** "5% to 17%", "0 to 0.7" */
export const between = (k: MetricKey, s: { p25: number; p75: number }): string => `${round(k, s.p25)} to ${round(k, s.p75)}`;
const count = (n: number): string => n.toLocaleString('en-IN');

/** What is usual, in two sentences, or nothing while no figures are there. */
export function usualWords(k: MetricKey, u: UsualMetric | null | undefined): string | null {
  const e = u?.everyone;
  if (!e) return null;
  return `Of the ${count(e.companies)} NSE companies with this figure, half are between ${round(k, e.p25)} and ${round(k, e.p75)}, and the middle one is at ${round(k, e.median)}. One in ten is above ${round(k, e.p90)}.`;
}

/** Who is below zero, or for a P/E who has none. */
export function belowZero(k: MetricKey, n: number): string | null {
  if (!n) return null;
  if (k === 'pe') return `Another ${count(n)} made a loss over their last four quarters, so they have no P/E.`;
  if (k === 'cagr') return `${count(n)} of them sell less than three years ago.`;
  return k === 'roe' || k === 'margin' ? `${count(n)} of them made a loss.` : null;
}

const day = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

/** Where the figures are from. `old`: they are as of an earlier day (decision 47), so the day we last read the filings isn't theirs. */
export function basis(k: MetricKey, u: UsualMetric, old = false): string {
  const n = u.everyone?.companies ?? 0;
  const when = u.period ? `${k === 'promoter' ? 'The newest shareholding each company filed' : k === 'cagr' ? 'Each company’s newest full year' : 'Each company’s newest accounts'}, for most of them to ${day(u.period)}` : 'The newest figure for each company';
  const read = u.read_on && !old ? `, as read on ${day(u.read_on)}` : '';
  const from = u.from_filings >= n ? ' All of it comes from the companies’ own filings.'
    : u.from_filings > 0 ? ` ${count(u.from_filings)} of the ${count(n)} figures come from the companies’ own filings, the rest from Yahoo Finance.` : '';
  return `${when}${read}.${from}`;
}

/** The kinds of business from the highest middle company to the lowest. Neither end is the better one. */
export const byMiddle = (groups: SectorSpread[]): SectorSpread[] => [...groups].sort((a, b) => b.median - a.median || a.label.localeCompare(b.label, 'en'));

const HAVE: Record<MetricKey, string> = { pe: 'a P/E', roe: 'a return on equity', de: 'a debt to equity', margin: 'a net profit margin', promoter: 'a promoter holding', cagr: 'yearly sales growth' };
/** For search results and shared links. */
export function metricDescription(k: MetricKey, u: UsualMetric | null): string {
  const p = METRIC_PAGES[k], e = movesWithPrices(k) ? null : u?.everyone;
  return e ? `Half of ${count(e.companies)} NSE companies have ${HAVE[k]} between ${round(k, e.p25)} and ${round(k, e.p75)}. See what is usual by kind of business, a worked sum, and when it misleads.` : p.short;
}
