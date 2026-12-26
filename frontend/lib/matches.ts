// How the "Fits my profile" page words its checks, sizes and exits. The rules themselves are in
// lib/profile.ts. Pure functions with only type imports, tested in lib/matches.test.ts.
import type { Candidate, Match, Profile, Removal } from './profile';

interface Rules { caps: readonly ('large' | 'mid' | 'small')[]; minCap: number; minScore: number; maxDe: number | null; noPledges: boolean }

/** What every listed company has passed, a few words each. Debt isn't checked for lenders. */
export function checkWords(r: Rules, onlyLenders = false): string[] {
  const size = r.caps.includes('small') ? `Worth ₹${r.minCap.toLocaleString('en-IN')} crore or more` : r.caps.includes('mid') ? 'Large or mid-sized' : 'Large companies';
  return [
    size, `Score ${r.minScore} or more`, ...(r.maxDe === null || onlyLenders ? [] : [`Debt ${r.maxDe}× equity or less`]),
    ...(r.noPledges ? ['No pledged shares'] : []), 'No red flags',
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

/** Figures so unusual that they say more about the accounts than the business: a reason to read on, not to be impressed. */
export function lookCloser(s: Pick<Candidate, 'roe' | 'cagr' | 'margin' | 'one_off_gain'>, lender: boolean): string[] {
  const out: string[] = [], gain = s.one_off_gain;
  if (gain) out.push(gain.text.split('. ')[0].replace(/\.$/, ''));
  if (s.cagr !== null && s.cagr >= 100) out.push(`Revenue growth of ${s.cagr.toFixed(0)}% a year often means a tiny start or a merger`);
  if (!lender && !(gain && 'margin' in gain.figures) && s.margin !== null && s.margin >= 60) out.push(`A ${s.margin.toFixed(0)}% net margin is rare: check for a one-off gain`);
  if (!(gain && 'roe' in gain.figures) && s.roe !== null && s.roe >= 60) out.push(`Return on equity of ${s.roe.toFixed(0)}% can come from very little equity`);
  return out;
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
