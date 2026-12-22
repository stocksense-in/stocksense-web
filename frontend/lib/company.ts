// The stock page's address (?s=INFY&tab=financials) and its tabs. Pure, tested in lib/commands.test.ts.

export type CompanyTab = 'score' | 'checklist' | 'financials' | 'holders' | 'dividends' | 'events' | 'calls' | 'peers' | 'news';
export const COMPANY_TABS: { id: CompanyTab; label: string }[] = [
  { id: 'score', label: 'Score breakdown' }, { id: 'checklist', label: 'Before you buy' }, { id: 'financials', label: 'Financials' },
  { id: 'holders', label: 'Holders' }, { id: 'dividends', label: 'Dividends' }, { id: 'events', label: 'Filings' },
  { id: 'calls', label: 'Earnings call' }, { id: 'peers', label: 'Peers' }, { id: 'news', label: 'News' },
];

export const SYMBOL_RE = /^[A-Za-z0-9&_-]{1,20}$/;
export const DEFAULT_SYMBOL = 'INFY';

/** The company and tab an address names. Anything malformed falls back to the default. */
export function companyFromParams(params: URLSearchParams | null): { symbol: string; tab: CompanyTab } {
  const raw = params?.get('s') ?? '';
  const tab = COMPANY_TABS.find(t => t.id === params?.get('tab'))?.id ?? 'score';
  return { symbol: SYMBOL_RE.test(raw) ? raw.toUpperCase() : DEFAULT_SYMBOL, tab };
}

export function companyHref(symbol: string, tab: CompanyTab = 'score'): string {
  return `/analysis?s=${encodeURIComponent(symbol.toUpperCase())}${tab === 'score' ? '' : `&tab=${tab}`}`;
}
