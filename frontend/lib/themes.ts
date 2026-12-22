// Themes: niche areas of the market, each company placed there by its own filing (backend/stocksense/themes.py).
// How the page groups companies and words what it knows. Pure functions, tested in lib/themes.test.ts.
import type { ThemeCompany, TypicalPe } from './api';

export const themeHref = (id?: string): string => (id ? `/themes?t=${encodeURIComponent(id)}` : '/themes');

/** The theme an address asks for; null for the list. */
export function themeId(params: { get(name: string): string | null }): string | null {
  const id = (params.get('t') ?? '').trim().toLowerCase();
  return /^[a-z][a-z0-9-]{1,40}$/.test(id) ? id : null;
}

export type SizeGroup = 'small' | 'mid' | 'large' | 'unknown';
export const GROUP_WORDS: Record<SizeGroup, { title: string; sub: string }> = {
  small: { title: 'Small companies', sub: 'Worth under ₹30,000 crore.' },
  mid: { title: 'Mid-sized companies', sub: 'Worth ₹30,000 crore to ₹1 lakh crore.' },
  large: { title: 'Large companies', sub: 'Worth ₹1 lakh crore or more. This theme is often one part of what they do.' },
  unknown: { title: 'Size not known', sub: 'We have no market value for these today.' },
};

/** Smallest first, in the screener's sizes. Empty groups are left out. */
export function sizeGroups<T extends Pick<ThemeCompany, 'stock'>>(members: T[]): { size: SizeGroup; members: T[] }[] {
  const of = (cap: number | null): SizeGroup => (cap === null ? 'unknown' : cap >= 100_000 ? 'large' : cap >= 30_000 ? 'mid' : 'small');
  const sorted = [...members].sort((a, b) => (a.stock.market_cap ?? Infinity) - (b.stock.market_cap ?? Infinity));
  return (['small', 'mid', 'large', 'unknown'] as const)
    .map(size => ({ size, members: sorted.filter(m => of(m.stock.market_cap) === size) }))
    .filter(g => g.members.length > 0);
}

const pct = (n: number) => `${n < 10 ? Number(n.toFixed(1)) : Math.round(n)}%`;

/** How much of the business the theme is: the filing's own figure, or a plain "not stated". */
export function shareWords(m: Pick<ThemeCompany, 'share' | 'near' | 'evidence'> & { stock: { industry: string | null } }): { main: string; sub: string } {
  if (m.share !== null) {
    // An annual report lists products line by line, and only lines that are clearly the theme are added up.
    const report = !m.evidence.some(e => e.kind === 'share' && e.source.startsWith('Earnings call'));
    return report
      ? { main: `At least ${pct(m.share)} of sales`, sub: 'Products its annual report names for this. More may be listed under other names' }
      : { main: `About ${pct(m.share)} of sales`, sub: 'Said in an earnings call, for the period it covers' };
  }
  const industry = m.stock.industry;
  if (m.near) return { main: 'Share of sales not stated', sub: industry ? `Its industry is close to this: ${industry}` : '' };
  return { main: 'Share of sales not stated', sub: industry ? `This may be only a part of what it does. Its industry: ${industry}` : 'This may be only a part of what it does' };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "20 Feb 2025" */
export function filedOn(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** A note when the newest filing is over a year old: the company may have moved on. */
export function oldNews(latest: string, today: string): string | null {
  const age = (Date.parse(today) - Date.parse(latest.slice(0, 10))) / 86_400_000;
  return age > 365 ? `The newest filing that shows this is from ${filedOn(latest)}. Check that it still does it` : null;
}

export const KIND_WORDS: Record<string, string> = { order: 'Work it won', making: 'What it made or opened', share: 'Its share of sales', says: 'What it told investors' };

/** What the theme costs today against every company we cover. Null when too few companies have a P/E. */
export function priceWords(theme: TypicalPe, market: TypicalPe): { head: string; text: string } | null {
  if (theme.median === null || !market.median) return null;
  const ratio = theme.median / market.median;
  const out = theme.without ? ` ${theme.without} more ${theme.without === 1 ? 'has' : 'have'} no P/E, usually because of a loss.` : '';
  const from = `This is the middle one of ${theme.counted} companies here, and of ${market.counted.toLocaleString('en-IN')} in the whole market.${out}`;
  if (ratio >= 1.15) {
    return { head: ratio >= 1.8 ? `About ${ratio.toFixed(ratio >= 3 ? 0 : 1)} times the market’s price for a rupee of profit` : 'Dearer than the market',
      text: `Buyers already expect these profits to grow faster than others. If they only grow as fast, the price can fall even when nothing goes wrong. ${from}` };
  }
  if (ratio <= 0.87) return { head: 'Cheaper than the market', text: `That isn’t a bargain by itself. It often means buyers doubt the profits will last. ${from}` };
  return { head: 'Priced about like the market', text: `Buyers aren’t paying extra for the theme as a whole, but single companies differ a lot, so look at each one’s own P/E. ${from}` };
}

/** "24 companies, 21 of them small" */
export function countWords(companies: number, smaller: number): string {
  const all = `${companies} ${companies === 1 ? 'company' : 'companies'}`;
  return smaller === 0 ? all : smaller === companies ? `${all}, all small` : `${all}, ${smaller} of them small`;
}
