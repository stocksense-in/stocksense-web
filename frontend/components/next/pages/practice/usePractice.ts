'use client';
// What the practice page loads: prices each minute (safety sales are checked as they arrive) and daily closes.
// The portfolio and every rule are shared with the classic page: lib/paperStore.ts and lib/paper.ts.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { applyStops, benchmarkSince, historyRange, valueHistory, type Close, type Portfolio, type Trade } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';

const REFRESH_MS = 60_000;

/** undefined until asked for, null when the API doesn't know the company. */
export type Quotes = Record<string, StockOut | null | undefined>;
export interface SafetySale { trade: Trade; name: string }

/** Latest prices for these companies, every minute. `offline` is the last attempt having failed. */
export function useQuotes(symbols: string[], onPrices: (prices: Record<string, number | null>) => void) {
  const [quotes, setQuotes] = useState<Quotes>({});
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const load = async () => {
      const page = await api.screen({ symbols: key, page_size: 100 }, ctl.signal);
      if (ctl.signal.aborted) return;
      setOffline(page === null);
      if (!page) return;
      const found = Object.fromEntries(page.results.map(s => [s.symbol, s]));
      setQuotes(q => ({ ...q, ...Object.fromEntries(key.split(',').map(s => [s, null])), ...found }));
      onPrices(Object.fromEntries(page.results.map(s => [s.symbol, s.price])));
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, [key, onPrices, attempt]);
  const retry = useCallback(() => setAttempt(a => a + 1), []);
  return { quotes, offline, retry };
}

/** Sells what has fallen to its limit whenever prices arrive, and keeps each sale until it is dismissed. */
export function useSafetySales() {
  const { current, update } = usePaperPortfolio();
  const [sales, setSales] = useState<SafetySale[]>([]);
  const check = useCallback((prices: Record<string, number | null>) => {
    const saved = current();
    if (!saved.positions.some(p => p.stopPct != null)) return;
    const { portfolio, hit } = applyStops(saved, prices, new Date());
    if (!hit.length) return;
    update(portfolio);
    setSales(xs => [...xs, ...hit.map(trade => ({ trade, name: saved.positions.find(p => p.symbol === trade.symbol)?.name ?? trade.symbol }))]);
  }, [current, update]);
  const dismiss = useCallback((id: number) => setSales(xs => xs.filter(x => x.trade.id !== id)), []);
  const clear = useCallback(() => setSales([]), []);
  return { sales, check, dismiss, clear };
}

/** NIFTY 50 over the same days, and the portfolio's value at each close. `nifty` is null when it didn't load. */
export function useHistory(p: Portfolio | null, attempt: number) {
  const [data, setData] = useState<{ of: string; nifty: Close[] | null; closes: Record<string, Close[] | null> } | null>(null);
  const startedAt = p?.startedAt;
  // Sold companies too: they were held on some of those days.
  const traded = [...new Set((p?.trades ?? []).map(t => t.symbol))].sort().join(',');
  useEffect(() => {
    if (!startedAt) return;
    const ctl = new AbortController();
    const range = historyRange(startedAt, new Date());
    const symbols = traded ? traded.split(',') : [];
    Promise.all(['NIFTY50', ...symbols].map(s => api.history(s, range, ctl.signal))).then(([n, ...rest]) => {
      if (ctl.signal.aborted) return;
      setData({ of: startedAt, nifty: n?.points ?? null, closes: Object.fromEntries(symbols.map((s, i) => [s, rest[i]?.points ?? null])) });
    });
    return () => ctl.abort();
  }, [startedAt, traded, attempt]);
  // After starting again, the old portfolio's figures no longer apply.
  const mine = data && data.of === startedAt ? data : null;
  const byDay = useMemo(() => (p && mine ? valueHistory(p, mine.closes, mine.nifty, new Date()) : []), [p, mine]);
  return { loading: !!p && !mine, failed: mine !== null && mine.nifty === null, benchmark: mine?.nifty && startedAt ? benchmarkSince(mine.nifty, startedAt) : null, byDay };
}
