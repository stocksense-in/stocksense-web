// How the "Fits my profile" page words its checks, sizes and exits. The rules themselves are in
// lib/profile.ts. Pure functions with only type imports, tested in lib/matches.test.ts.
import type { Candidate, Match, Profile, Removal } from './profile';

interface Rules { caps: readonly ('large' | 'mid' | 'small')[]; minCap: number; minScore: number; maxDe: number | null; maxPe?: number | null; noPledges: boolean }

/** What every listed company has passed, a few words each. Debt isn't checked for lenders. */
export function checkWords(r: Rules, onlyLenders = false): string[] {
  const size = r.caps.includes('small') ? `Worth ₹${r.minCap.toLocaleString('en-IN')} crore or more` : r.caps.includes('mid') ? 'Large or mid-sized' : 'Large companies';
  return [
    size, `Score ${r.minScore} or more`, ...(r.maxDe === null || onlyLenders ? [] : [`Debt ${r.maxDe}× equity or less`]),
    ...(r.maxPe ? [`Price ${r.maxPe}× a year’s profit or less`] : []), ...(r.noPledges ? ['No pledged shares'] : []), 'No red flags',
  ];
}

/** "Balanced growth, 3 years, ₹1,00,000, any sector" */
export function profileLine(p: Profile, label: string, horizon: string, sectors: string[]): string {
  return [label, horizon, `₹${p.capital.toLocaleString('en-IN')}`, sectors.length ? sectors.join(', ') : 'any sector'].join(', ');
}

/** What one position's money buys at today's price, or at that of `day` ("23 Nov") when the site shows old ones. */
export function buysLine(shares: number, price: number | null, perStock: number, day: string | null = null): { main: string; sub: string } {
  const rs = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  if (price === null) return { main: day ? 'No price' : 'No price today', sub: '' };
  if (shares < 1) return { main: `One share costs ${rs(price)}`, sub: `More than your ${rs(perStock)}` };
  return { main: `${rs(perStock)} buys ${shares.toLocaleString('en-IN')} share${shares === 1 ? '' : 's'}`, sub: `${rs(shares * price)} at ${day ? `the price of ${day}` : 'today’s price'}` };
}

/** What would take a company off the list: its nearest limits first, then the filings that always would. */
export function removalWords(removal: Removal[], noPledges: boolean): string[] {
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  return [...removal.map(r => cap(r.rule)), `It files a red flag, such as a default or an auditor resigning${noPledges ? ', or its promoters pledge shares' : ''}`];
}

/** From here a price rests on years of growth that haven’t happened: weak for every kind of business in the score’s own lines. */
export const HIGH_PE = 50;
/** More of a share than this part of a usual day’s trade moves its price, for the one who buys and later for the one who sells. */
export const BIG_PART = 0.01;

type Looked = Pick<Candidate, 'roe' | 'cagr' | 'margin' | 'one_off_gain'> & Partial<Pick<Candidate, 'pe' | 'price' | 'week52_high' | 'week52_low' | 'idea'>>;

/** Figures so unusual that they say more about the accounts than the business, and a price, a fall or a rise that asks for an explanation:
 *  reasons to read on, not to be impressed. `part`: rupees that would go into this one company. */
export function lookCloser(s: Looked, lender: boolean, part = 0): string[] {
  const out: string[] = [], gain = s.one_off_gain, { pe = null, price = null, week52_high: high = null, week52_low: low = null } = s;
  const traded = s.idea?.traded ?? 0, pledged = s.idea?.pledged ?? 0;
  if (gain) out.push(gain.text.split('. ')[0].replace(/\.$/, ''));
  if (s.cagr !== null && s.cagr >= 100) out.push(`Revenue growth of ${s.cagr.toFixed(0)}% a year often means a tiny start or a merger`);
  if (s.cagr !== null && s.cagr < 0) out.push('Its sales have shrunk over three years');
  if (!lender && !(gain && 'margin' in gain.figures) && s.margin !== null && s.margin >= 60) out.push(`A ${s.margin.toFixed(0)}% net margin is rare: check for a one-off gain`);
  if (!(gain && 'roe' in gain.figures) && s.roe !== null && s.roe >= 60) out.push(`Return on equity of ${s.roe.toFixed(0)}% can come from very little equity`);
  if (pe !== null && pe >= HIGH_PE) out.push(`Its price is ${pe.toFixed(0)} times a year’s profit: if growth disappoints, it can fall far`);
  if (price && high && price <= 0.6 * high) out.push(`Its price is ${Math.round((1 - price / high) * 100)}% below its highest of the past year: find out why`);
  if (price && low && price >= 2 * low) out.push('Its price has more than doubled from its lowest of the past year: that is no sign of what comes next');
  if (pledged >= 10) out.push(`Its promoters have pledged ${pledged.toFixed(0)}% of their shares for loans: lenders can sell them when the price falls`);
  if (traded > 0 && part > BIG_PART * traded) out.push(`${share(part / traded)} of what usually changes hands in a day would be yours: buy and sell it in small pieces`);
  return out;
}

const share = (v: number) => (v < 0.1 ? `${(v * 100).toFixed(0)}%` : v < 1 ? `${Math.round(v * 10) * 10}%` : 'More than all');

/** What could go wrong, for every company on a list that suggests some: what already has. */
export function badTimes(s: Pick<Candidate, 'idea'>): string {
  const fall = s.idea?.fall;
  return fall ? `In the past five years its price once fell ${Math.abs(fall.pct).toFixed(0)}% from a high` : 'One company can lose half its value, or all of it';
}

type Size = 'large' | 'mid' | 'small';

/** The list in two parts, order kept: large companies, and the rest under a title that names the sizes in it.
 *  `sizeOf` is the one in lib/screens.ts. */
export function bySize<T extends Candidate>(matches: Match<T>[], sizeOf: (cap: number | null) => Size | null): { rest: Match<T>[]; title: string; large: Match<T>[] } {
  const is = (size: Size) => matches.filter(m => sizeOf(m.stock.market_cap) === size);
  const large = is('large'), mid = is('mid').length > 0, small = is('small').length > 0;
  return { rest: matches.filter(m => !large.includes(m)), title: mid && small ? 'Mid-sized and small companies' : mid ? 'Mid-sized companies' : 'Small companies', large };
}

/** What owning a smaller company asks of someone, without softening it. */
export const SMALL_RISKS: { title: string; text: string }[] = [
  { title: 'Prices swing harder', text: 'In a bad market smaller companies usually fall further than large ones, and can take years to come back. Some never do.' },
  { title: 'Selling can be slow', text: 'Fewer people trade these shares. On a bad day you may have to accept a lower price, or wait, to get out.' },
  { title: 'One setback hurts more', text: 'Losing one big customer, plant or loan can undo years of profit. A large company has more to fall back on.' },
  { title: 'Problems surface late', text: 'Fewer analysts and reporters follow them, so trouble may reach the price before it reaches the news.' },
];
