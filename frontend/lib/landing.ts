// The landing page's example and worked figures. The example is one real company's P/E on a rule with the
// largest companies in its industry; it says where the figure sits, never whether that is good.
// Pure, tested in lib/landing.test.ts.
import type { LearnMetrics, StockOut } from './api';

/** Three large companies whose industries usually have very different P/Es. */
export const EXAMPLES = [
  { symbol: 'INFY', short: 'Infosys', sector: 'it' },
  { symbol: 'HDFCBANK', short: 'HDFC Bank', sector: 'bank' },
  { symbol: 'HINDUNILVR', short: 'Hindustan Unilever', sector: 'fmcg' },
] as const;

export type ExampleSymbol = (typeof EXAMPLES)[number]['symbol'];

/** How many of an industry's largest companies are drawn as marks. */
export const MARKS = 100;

export interface Example {
  name: string;
  /** "IT Services companies" */
  group: string;
  pe: number;
  /** The middle half of the group. */
  low: number;
  high: number;
  /** The right-hand end of the rule; it starts at 0. */
  end: number;
  /** P/Es of the group's largest companies that fit on the rule. */
  marks: number[];
  /** How many were beyond its end. */
  beyond: number;
}

/** One rule for every company, so changing company moves the needle and not the scale. */
export const ruleEnd = (...values: number[]): number => Math.max(60, Math.ceil(Math.max(...values) / 20) * 20);

export const ruleTicks = (end: number): number[] => {
  const step = end <= 60 ? 10 : end <= 120 ? 20 : 50;
  return Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);
};

/** Null when anything the example needs is missing: a loss-making year has no P/E, for one. */
export function readExample(name: string, symbol: string, rows: StockOut[] | undefined, guide: LearnMetrics | null): Example | null {
  const pe = rows?.find(r => r.symbol === symbol)?.pe;
  const peers = guide?.metrics.find(m => m.metric === 'pe')?.peers;
  if (!rows || !pe || pe <= 0 || !peers || peers.p25 === null || peers.p75 === null) return null;
  const end = ruleEnd(pe, peers.p75);
  const all = rows.flatMap(r => (r.pe && r.pe > 0 ? [r.pe] : []));
  const marks = all.filter(v => v <= end);
  return { name, group: peers.group, pe, low: peers.p25, high: peers.p75, end, marks, beyond: all.length - marks.length };
}

/** Shown, and labelled as made up, when live figures don't arrive. */
export const SAMPLE: Example = { name: 'Example company', group: 'similar companies', pe: 18, low: 15, high: 40, end: 60, marks: [], beyond: 0 };

/** The figure in "You pay ₹14.63 for each ₹1 of Infosys’s yearly profit." */
export const costOfProfit = (pe: number): string => `₹${pe.toFixed(2)}`;

/** Where the figure sits. The quarter marks make "most" true: past one, it is beyond three in four. */
export function whereItSits(e: Pick<Example, 'pe' | 'low' | 'high' | 'group'>): string {
  const range = `the middle half are between ${Math.round(e.low)} and ${Math.round(e.high)}`;
  if (e.pe < e.low) return `That’s lower than most ${e.group}: ${range}.`;
  if (e.pe > e.high) return `That’s higher than most ${e.group}: ${range}.`;
  return `That’s usual for ${e.group}: ${range}.`;
}

/** What each thin mark on the rule is. */
export function marksWords(e: Example): string | null {
  if (!e.marks.length) return null;
  return `One of the largest ${e.group}${e.beyond ? ` (${e.beyond} more ${e.beyond === 1 ? 'is' : 'are'} past ${e.end})` : ''}`;
}
