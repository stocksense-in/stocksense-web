// Which day the prices are from when the site shows old ones on purpose (STOCKSENSE_DELAYED_PRICES on the API, see
// docs/launch-checklist.md). The API says so on every answer, in a header; without the header prices are current and
// nothing here applies. Pure, tested in lib/pricesAsOf.test.ts. What the site heard last is in lib/pricesAsOfStore.ts.
import type { MarketStatus } from './market';

export const HEADER = 'X-Prices-As-Of';
export const LAG_DAYS = 30;

export interface Late {
  /** The day of the prices (YYYY-MM-DD); null while there are none old enough, and before the API has answered. */
  day: string | null;
  /** The day up to which splits and bonuses are allowed for in them: a share price from November in December's shares. */
  shares: string | null;
  /** Nothing has been heard yet: only that this site shows old prices. */
  waiting?: boolean;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11-23; shares=2026-12-24". Anything there that can't be read means no day, never current prices. */
export function readLate(header: string | null | undefined): Late | null {
  if (header == null) return null;
  const [day, ...rest] = header.split(';').map(s => s.trim());
  const shares = rest.find(s => s.startsWith('shares='))?.slice(7) ?? '';
  return DAY.test(day) ? { day, shares: DAY.test(shares) ? shares : day } : { day: null, shares: null };
}

/** Whether two answers' prices are from the same day, with the same splits allowed for. */
export const sameDay = (a: Late | null, b: Late | null): boolean => !a === !b && a?.day === b?.day && a?.shares === b?.shares;

const words = (day: string, month: 'long' | 'short') =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month, ...(month === 'long' ? { year: 'numeric' } : {}) });
/** "23 November 2026" */
export const longDay = (day: string): string => words(day, 'long');
/** "23 Nov" */
export const lateDay = (day: string): string => words(day, 'short');

/** `live` when prices are current; otherwise what `old` makes of the day, or `none` when there isn't one. */
export function dated(late: Late | null, live: string, old: (day: string) => string, none: string): string {
  return !late ? live : late.day ? old(lateDay(late.day)) : none;
}

/** For the end of a sentence about a price: " today", " on 23 Nov", or nothing. */
export const onDay = (late: Late | null): string => dated(late, ' today', d => ` on ${d}`, '');

/** A rule in words with "(now 83)" in it (lib/profile.ts): the figure is the one shown here, which isn't today's. */
export const asShown = (late: Late | null, rule: string): string => (late ? rule.replace(/\(now ([^)]+)\)/g, '($1 here)') : rule);

/** The line on every page. */
export function lateNotice(l: Late): string {
  if (l.day) return `Share and index prices here are the closing prices of ${longDay(l.day)}: this site shows them at least ${LAG_DAYS} days late. Market values, P/Es, scores and charts use that day too. Filings, news and fund values are newer.`;
  return l.waiting ? `Share and index prices on this site are at least ${LAG_DAYS} days old.`
    : `Share and index prices aren’t shown right now. This site only shows prices at least ${LAG_DAYS} days old, and none are ready.`;
}

/** The top bar's badge: never "open", because these prices don't move with the market. */
export function lateStatus(l: Late): MarketStatus {
  return { open: false, label: l.day || l.waiting ? 'Delayed prices' : 'No prices', prices: l.day ? `Close ${lateDay(l.day)}` : '', title: lateNotice(l) };
}
