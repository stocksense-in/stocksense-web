// Finding what trades on the exchange: companies and ETFs in one list, as they stand side by side in a demat account.
import { api, fmtRupees, type StockOut } from '@/lib/api';
import type { Etf } from '@/lib/etf';
import { wasText } from '@/lib/oldSymbol';
import { Badge } from '../../ui/Badge';

export type Listed = { etf: null; x: StockOut } | { etf: true; x: Etf };
export const listedName = ({ x }: Listed): string => x.name ?? x.symbol;

/** What tells it from others of its name: for a company the symbol it had, if it was found by that, and its sector. */
export const listedNote = (p: Listed): string => (p.etf ? `ETF${p.x.follows ? `, follows ${p.x.follows}` : ''}` : [wasText(p.x.was), p.x.sector_label].filter(Boolean).join(', '));

/** The ETFs come first when the words name one. */
export async function findListed(words: string, signal: AbortSignal, most = 6): Promise<Listed[] | null> {
  const [shares, found] = await Promise.all([api.search(words, signal), api.etfSearch(words, 5, signal)]);
  if (!shares && !found) return null;
  const stocks = (shares ?? []).slice(0, most).map((x): Listed => ({ etf: null, x })), etfs = (found?.etfs ?? []).slice(0, 5).map((x): Listed => ({ etf: true, x }));
  const first = /\betfs?\b|bees\b/i.test(words) || etfs.some(e => e.x.symbol === words.trim().toUpperCase());
  return first ? [...etfs, ...stocks.slice(0, 2)] : [...stocks, ...etfs.slice(0, stocks.length > 3 ? 3 : 5)];
}

export function ListedRow({ p }: { p: Listed }) {
  return (
    <>
      <span className="nx-clip">{listedName(p)}</span>
      <small>{p.etf ? <><Badge>ETF</Badge> </> : null}{[p.x.symbol, p.etf ? null : wasText(p.x.was), p.x.price == null ? null : fmtRupees(p.x.price)].filter(Boolean).join(', ')}</small>
    </>
  );
}
