// Prices for a practice portfolio, which holds shares and ETFs side by side under their symbols.
import { api, type StockOut } from './api';
import { etfAsQuote, quotesFor } from './etfHeld';

/** The latest price of each symbol that has one; null when they don't load. ETFs are asked for only when a symbol isn't a company's. */
export async function practiceQuotes(symbols: string, signal?: AbortSignal): Promise<StockOut[] | null> {
  const page = await api.screen({ symbols, page_size: 100 }, signal);
  if (!page) return null;
  const rest = symbols.split(',').filter(s => !page.results.some(x => x.symbol === s));
  if (!rest.length) return page.results;
  const got = await api.etfsOf(rest.join(','), signal);
  if (!got) return null;
  return [...page.results, ...Object.entries(quotesFor(rest, got.etfs)).flatMap(([s, e]) => (e ? [etfAsQuote(e, s)] : []))];
}
