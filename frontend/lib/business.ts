import type { Business, SalesSplit } from './api';

/** What the "How it earns its money" panel says around a company's own quotes. Every line here only restates a filed figure. */

export const NSE_REPORTS = 'https://www.nseindia.com/companies-listing/corporate-filings-annual-reports';

export const filedDay = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const shareShown = (pct: number) => (pct <= 0 ? '0%' : pct < 1 ? 'under 1%' : `${Math.round(pct)}%`);

const isRest = (name: string) => /^others?\b/i.test(name);

/** The biggest part, and how much hangs on it. */
export function mainPart(s: SalesSplit): string {
  if (s.by === 'customer') return 'These are the kinds of customers that pay it, not what it does for them.';
  const named = s.parts.filter(p => !isRest(p.name));
  const top = named[0];
  if (!top) return '';
  const share = shareShown(top.share);
  // Some names are a whole clause from the industry codes. The list below the line shows them once already.
  if (top.name.length > 60) return top.share >= 50 ? `One part brings ${share} of it.` : `No single part brings half. The largest brings ${share}.`;
  if (top.share >= 90) return `Nearly all of it comes from one place: ${top.name}, ${share}.`;
  if (top.share >= 50) return `${top.share < 51 ? 'About half' : 'Over half'} comes from ${top.name}: ${share}.`;
  return `No single part brings half. The largest is ${top.name}, ${share}.`;
}

/** What the figures cover. */
export function covers(s: SalesSplit): string {
  if (!s.to) return 'Shares of a year’s sales, from the table of products in its annual report.';
  const year = new Date(s.to + 'T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  return `Shares of sales in the year to ${year}${s.group ? ', for the company and those it controls' : ''}.`;
}

/** Sales between a company's own parts are in every share, so the shares are rougher when they are large. */
export function internalNote(s: SalesSplit): string | null {
  return s.internal ? `These include what its parts sold to each other, ${shareShown(s.internal)} of the total.` : null;
}

/** `group`: the split above covers the companies it controls too, and this doesn't (Tata Motors: Jaguar Land Rover, and under 1% exports). */
export function exportsWords(pct: number, group = false): string {
  const whose = group ? 'of what the Indian company itself sells' : 'of its sales';
  const said = pct <= 0 ? `None ${whose} is exported.` : `${pct < 1 ? 'Under 1%' : shareShown(pct)} ${whose} is exported.`;
  return group ? `${said} What the companies it controls sell abroad isn’t in this.` : said;
}

/** The questions its filings gave no reliable answer to, so the page can say so. */
export function gaps(b: Business | null): string[] {
  if (!b) return ['what it does', 'where its sales come from', 'who buys', 'what could hurt it'];
  return [
    b.about ? null : 'what it does in one plain sentence',
    b.sales || b.only ? null : 'where its sales come from',
    b.customers || b.sales?.by === 'customer' ? null : 'who buys',
    b.risks.length ? null : 'what could hurt it',
  ].filter((x): x is string => x !== null);
}

export function listed(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}
