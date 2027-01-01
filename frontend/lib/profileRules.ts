// What each answer about risk lets in, and its name. A page that only names a profile needs no more than this; lib/profile.ts applies the limits.
import type { Risk } from './profileBook';

interface Rules {
  minCap: number; caps: ('large' | 'mid' | 'small')[]; minScore: number; maxDe: number | null; maxPe: number | null;
  noPledges: boolean; holdings: number; label: string; desc: string;
}

export const RULES: Record<Risk, Rules> = {
  conservative: {
    minCap: 100_000, caps: ['large'], minScore: 60, maxDe: 0.5, maxPe: 50, noPledges: true, holdings: 12,
    label: 'Capital first',
    desc: 'Large companies only, with little debt, a strong score, a price of at most 50 times a year’s profit, no pledged promoter shares and no red-flag filings. '
      + 'Spread over more stocks so no single one can hurt much.',
  },
  moderate: {
    minCap: 30_000, caps: ['large', 'mid'], minScore: 55, maxDe: 1, maxPe: 50, noPledges: true, holdings: 10,
    label: 'Balanced growth',
    desc: 'Large and mid-sized companies with a good score, manageable debt, a price of at most 50 times a year’s profit, no pledged promoter shares and no '
      + 'red-flag filings.',
  },
  aggressive: {
    minCap: 5_000, caps: ['large', 'mid', 'small'], minScore: 50, maxDe: null, maxPe: null, noPledges: false, holdings: 7,
    label: 'Growth seeker',
    desc: 'Includes mid-sized and small companies (worth ₹5,000 crore or more, so shares trade easily) with a fair score and no '
      + 'red-flag filings. Fewer, larger positions: bigger swings both ways.',
  },
};

/** Past these a figure says more about the accounts than the business: lookCloser (lib/matches.ts) warns about it. */
export const ODD = { roe: 60, cagr: 100, margin: 60 };
