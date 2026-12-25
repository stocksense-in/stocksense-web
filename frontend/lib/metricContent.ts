import type { MetricKey } from './types';

/** Plain-language background for each scored metric: why it matters, and traps to look out for.
 * General teaching only — every figure on the site comes from the API, never from here. */
export interface MetricExplainer {
  /** The metric asked as a question, its usual name, and what it measures in one line. */
  question: string;
  name: string;
  meaning: string;
  why: string;
  risks: string[];
}

export const METRIC_CONTENT: Record<MetricKey, MetricExplainer> = {
  pe: {
    question: 'How much do you pay for profits?',
    name: 'P/E',
    meaning: 'What you pay for each ₹1 of the profit it makes in a year.',
    why: "P/E compares a share's price with the company's profit per share over the last year: it is what the market pays for today's profits. A high P/E means buyers expect profits to grow; a low one means they expect little growth, or some trouble. The number alone can't tell you whether those expectations are right — the company's growth and its sector can.",
    risks: [
      'A high P/E leaves little room for disappointment: if profits grow more slowly than hoped, the price can fall even while profits rise.',
      'In cyclical businesses such as metals, cement and autos, profits swing with the cycle, so the P/E often looks lowest when profits are near a peak.',
      "P/E only works when there is a profit. For a loss-making company it can't be read; look at sales growth and the path to profit instead.",
    ],
  },

  roe: {
    question: 'How well does it use its money?',
    name: 'Return on equity (ROE)',
    meaning: 'The profit it makes in a year on each ₹100 its owners have in it.',
    why: 'Return on equity is the profit a company earns on the money its shareholders have put in and left in the business. A company that keeps a high ROE for years can fund its growth from its own profits, without borrowing much or issuing new shares. One good year says much less than a steady record.',
    risks: [
      "In cyclical sectors a peak year can show an ROE the business won't repeat. Look at several years, not one.",
      'Banks and lenders work with a lot of borrowed money and must hold capital set by the regulator, so compare their ROE only with other lenders.',
    ],
  },

  de: {
    question: 'How much has it borrowed?',
    name: 'Debt to equity',
    meaning: 'What it has borrowed for each ₹1 its owners have in it.',
    why: "Debt to equity shows how much of the business is paid for with borrowed money rather than the owners' money. Interest and repayments are due whether sales are good or bad, so a heavily borrowed company has less room to get through a bad year, and higher interest rates cost it more. Debt that funds growth can be fine; what matters is whether profits cover the interest comfortably.",
    risks: [
      'The ratio shows the size of the debt, not the ability to pay it: a company with steady cash flows can carry more than one whose profits swing.',
      'Debt taken on to pay dividends or fund large acquisitions deserves more questions than debt that builds capacity the company needs.',
      "Loans against promoters' own shares (pledges) are not in the company's debt, but lenders can sell those shares if the price falls. A company's Holders tab shows them.",
    ],
  },

  margin: {
    question: 'How much of each sale does it keep?',
    name: 'Net profit margin',
    meaning: 'What is left from each ₹100 of sales after every cost and tax.',
    why: 'Net margin is the share of each sale left as profit after every cost, interest and tax. A company that holds its margin while it grows usually has some pricing power: customers keep paying even when its costs rise. If sales grow but margins keep shrinking, profits grow more slowly than sales, or not at all.',
    risks: [
      'Raw-material prices, such as crude oil or steel, can squeeze margins for a few quarters before a company is able to raise its own prices.',
      "One-off gains, like selling land or a business, can lift a single year's margin. A company's Financials tab shows how its margin has moved over the years.",
      'Price wars can hold down margins across a whole industry for years, not just for a quarter.',
    ],
  },

  promoter: {
    question: 'Do its owners hold a big share?',
    name: 'Promoter holding',
    meaning: 'The part of the company its founders or parent company own.',
    why: "Promoter holding is the share owned by the founders or the parent company. A large stake means the people running the company gain or lose along with other shareholders. It says something about alignment, not about how good the business is, and the way it changes over time says more than today's level.",
    risks: [
      'Pledged shares are a risk: if the price falls, lenders can sell them, which can push the price down further.',
      'A promoter stake can shrink because the company issued new shares, not because promoters sold. Check which happened before reading it as selling.',
      'Steady promoter selling over several quarters is worth asking about, even when each sale is small.',
    ],
  },

  cagr: {
    question: 'Is it growing?',
    name: 'Revenue growth',
    meaning: 'How much its sales have grown each year over the last three years.',
    why: 'Revenue growth shows whether the business is getting bigger. Margins can only improve so far, so lasting profit growth needs sales growth underneath it. Growth that comes with steady margins and a good ROE is worth more than growth bought with discounts or borrowed money.',
    risks: [
      'Three years is a short window: one unusual year at either end can make the growth rate look better or worse than the trend.',
      'Growth that depends on one large customer or a government contract can stop suddenly.',
      'Sales that rise with prices, as in metals or oil, are not the same as selling more. Check whether the company is selling more, not just charging more.',
    ],
  },
};

/** The order they are taught in. */
export const METRIC_KEYS: MetricKey[] = ['pe', 'roe', 'de', 'margin', 'promoter', 'cagr'];

/** "#roe" → 'roe': the metric an address points at. */
export const metricFromHash = (hash: string): MetricKey | null => METRIC_KEYS.find(k => `#${k}` === hash) ?? null;

/** A metric's figure with its unit: 31.9%, 0.44. */
export function metricValue(k: MetricKey, v: number): string {
  const n = v.toLocaleString('en-IN', { maximumFractionDigits: k === 'de' ? 2 : 1 });
  return k === 'pe' || k === 'de' ? n : `${n}%`;
}

/** The API's typical range as shown: "0.0–0.4" reads better as "0–0.4". */
export const rangeText = (typical: string): string => typical.replace(/\b0\.0(?=–|$|%)/g, '0');

/** The API's fixed lines ("Strong: 15% or more · Fair: 7–15% · Weak: below 7%") in their three parts. */
export function fixedScale(text: string | null): { strong: string; fair: string; weak: string } | null {
  const m = /^Strong: (.+) · Fair: (.+) · Weak: (.+)$/.exec(text ?? '');
  return m ? { strong: m[1], fair: m[2], weak: m[3] } : null;
}

/** What our words mean for a metric: where they begin, and what that compares a company with (`yardstick`, missing from an older API). */
export function fixedScaleSentence(text: string | null, yardstick?: string | null): string | null {
  const s = fixedScale(text);
  return s && `Our pages call ${s.strong} strong, and ${s.weak} weak.${yardstick ? ` ${yardstick}` : ''}`;
}
