// Links to a page with something chosen in it, and reading them back. Any page may hold such a link, so they are here and not beside
// the rules of the page they lead to: one link would bring all of those along (the tip check's are 25 kB of code). lib/checklist.ts,
// lib/compare.ts and lib/themes.ts pass theirs on, and test them. Lessons and funds: lib/addresses.ts.

const SYMBOL_RE = /^[A-Za-z0-9&_-]{1,20}$/; // as in lib/company.ts

// ── Practice ──

/** Whole shares the per-stock amount buys at this price. */
export function sharesFor(perStock: number, price: number | null): number {
  return price && price > 0 ? Math.floor(perStock / price) : 0;
}

export const MAX_PRACTICE_QTY = 100_000;

/** The Paper Trading link that preselects a stock and quantity. */
export function practiceHref(symbol: string, qty: number | null): string {
  const q = qty != null && qty > 0 ? `&q=${Math.min(qty, MAX_PRACTICE_QTY)}` : '';
  return `/paper-trading?s=${encodeURIComponent(symbol.toUpperCase())}${q}`;
}

/** The practice page with an order for this fund open, and reading that link back. */
export const practiceFundHref = (code: number): string => `/paper-trading?fund=${Math.trunc(code)}`;
export function practiceFund(params: URLSearchParams): number | null {
  const raw = params.get('fund') ?? '';
  return /^[1-9]\d{0,6}$/.test(raw) ? Number(raw) : null;
}

/** Reads ?s=SYMBOL&q=QTY back on the Paper Trading page; anything malformed is ignored. */
export function practiceParams(params: URLSearchParams): { symbol: string; qty: number | null } | null {
  const s = params.get('s') ?? '';
  if (!SYMBOL_RE.test(s)) return null;
  const raw = params.get('q') ?? '';
  const q = /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
  return { symbol: s.toUpperCase(), qty: q >= 1 && q <= MAX_PRACTICE_QTY ? q : null };
}

// ── Side by side ──

export const MAX_COMPARE = 3;

export function compareHref(symbols: string[]): string {
  return symbols.length ? `/compare?s=${symbols.map(s => encodeURIComponent(s.toUpperCase())).join(',')}` : '/compare';
}

// ── A theme ──

/** An ETF by its NSE symbol, or the list of them. */
export const etfHref = (symbol?: string): string => (symbol ? `/etfs/${encodeURIComponent(symbol)}` : '/etfs');
export const etfFromPath = (path: string | null): string | null => /^\/etfs\/([A-Za-z0-9-]{1,20})$/.exec(path ?? '')?.[1].toUpperCase() ?? null;

export const themeHref = (id?: string): string => (id ? `/themes/${encodeURIComponent(id)}` : '/themes');

/** The theme an address asks for; null for the list. */
export const themeId = (path: string | null): string | null => /^\/themes\/([a-z][a-z0-9-]{1,40})$/.exec(path ?? '')?.[1] ?? null;

// ── A tip ──

/** The link holds the share and nothing about the tip or the person. lib/tipCheck.ts has its own, the same: it reads what somebody pasted, and
 *  runs nothing from elsewhere. */
export const tipHref = (symbol?: string): string => (symbol ? `/tip-check?s=${encodeURIComponent(symbol.toUpperCase())}` : '/tip-check');
