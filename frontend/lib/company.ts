// The stock page's address (/stocks/INFY?tab=financials) and its tabs. Pure, tested in lib/commands.test.ts.

export type CompanyTab = 'score' | 'checklist' | 'financials' | 'holders' | 'dividends' | 'events' | 'calls' | 'peers' | 'news';
export const COMPANY_TABS: { id: CompanyTab; label: string }[] = [
  { id: 'score', label: 'Score breakdown' }, { id: 'checklist', label: 'Before you buy' }, { id: 'financials', label: 'Financials' },
  { id: 'holders', label: 'Holders' }, { id: 'dividends', label: 'Dividends' }, { id: 'events', label: 'Filings' },
  { id: 'calls', label: 'Earnings call' }, { id: 'peers', label: 'Peers' }, { id: 'news', label: 'News' },
];

export const SYMBOL_RE = /^[A-Za-z0-9&_-]{1,20}$/;
export const DEFAULT_SYMBOL = 'INFY';

/** The symbol in one part of an address, in capitals. null when it can't be one, or is garbled (a stray %). */
export function symbolFrom(part: string): string | null {
  try {
    const raw = decodeURIComponent(part);
    return SYMBOL_RE.test(raw) ? raw.toUpperCase() : null;
  } catch { return null; }
}

/** The company and tab an address names. Without a company, or with one that can't be, it is the example. */
export function companyFromAddress(path: string | null, params: { get(name: string): string | null } | null): { symbol: string; tab: CompanyTab; example: boolean } {
  const symbol = symbolFrom(/^\/stocks\/([^/]+)$/.exec(path ?? '')?.[1] ?? '');
  const tab = COMPANY_TABS.find(t => t.id === params?.get('tab'))?.id ?? 'score';
  return symbol ? { symbol, tab, example: false } : { symbol: DEFAULT_SYMBOL, tab, example: true };
}

export function companyHref(symbol: string, tab: CompanyTab = 'score'): string {
  return `/stocks/${encodeURIComponent(symbol.toUpperCase())}${tab === 'score' ? '' : `?tab=${tab}`}`;
}
