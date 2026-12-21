// The four headline indices, and when their prices were taken. The classic dashboard keeps its own copy
// (it is frozen); anything new should use this one.
import { api, type IndexQuote } from './api';
import { CLOSE_MIN, OPEN_MIN, ist, parseTime } from './market';
import { supabase } from './supabase';

export const INDICES = [
  { symbol: 'NIFTY50', label: 'NIFTY 50', means: 'The 50 largest companies on NSE. When people say “the market”, they usually mean this.' },
  { symbol: 'SENSEX', label: 'SENSEX', means: '30 large companies on BSE, India’s older exchange. It nearly always moves with NIFTY 50.' },
  { symbol: 'BANKNIFTY', label: 'BANK NIFTY', means: 'The largest banks. Banks lend to every other business, so it often leads the market.' },
  { symbol: 'INDIAVIX', label: 'INDIA VIX', means: 'How much traders expect prices to swing over the next 30 days. Lower means calmer; it says nothing about direction.' },
];

/** Index quotes from the API; if it is down, the latest prices in Supabase. */
export async function loadIndices(): Promise<IndexQuote[] | null> {
  const fromApi = await api.indices();
  if (fromApi) return fromApi;
  if (!supabase) return null;
  const { data, error } = await supabase.from('live_prices').select('symbol, price').in('symbol', INDICES.map(i => i.symbol));
  if (error || !data) return null;
  return (data as { symbol: string; price: number }[]).map(r => ({ symbol: r.symbol, label: r.symbol, price: r.price, change_pct: null, updated_at: null }));
}

/** When the latest quote was taken: "close of 11 Dec", or "11 Dec, 10:07 IST" during a session. */
export function pricesTaken(quotes: { updated_at: string | null }[] | null | undefined): string | null {
  const at = (quotes ?? []).map(q => parseTime(q.updated_at)).reduce<Date | null>((a, b) => (b && (!a || b > a) ? b : a), null);
  if (!at) return null;
  const { minutes } = ist(at);
  const closing = minutes >= CLOSE_MIN || minutes < OPEN_MIN;
  const when = at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...(closing ? {} : { hour: '2-digit', minute: '2-digit', hour12: false }) });
  return closing ? `close of ${when}` : `${when} IST`;
}
