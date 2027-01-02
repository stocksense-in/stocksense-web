'use client';
// What the practice page loads: prices each minute (safety sales are checked as they arrive) and daily closes.
// The portfolio and every rule are shared with the classic page: lib/paperStore.ts and lib/paper.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import type { FundDetail } from '@/lib/mf';
import { benchmarkSince, compareSameDay, historyRange, inPriceTime, markFunds, valueHistory, type Applied, type Close, type Portfolio, type Trade } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { settle, type Settled } from '@/lib/practiceActions';
import { practiceQuotes } from '@/lib/practiceQuotes';

const REFRESH_MS = 60_000;

/** undefined until asked for, null when the API doesn't know the company. */
export type Quotes = Record<string, StockOut | null | undefined>;
export interface SafetySale { trade: Trade; name: string }

/** Latest prices for these companies, every minute. `offline` is the last attempt having failed. */
export function useQuotes(symbols: string[], onPrices: (stocks: StockOut[]) => void) {
  const [quotes, setQuotes] = useState<Quotes>({});
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const load = async () => {
      const page = await practiceQuotes(key, ctl.signal);
      if (ctl.signal.aborted) return;
      setOffline(page === null);
      if (!page) return;
      const found = Object.fromEntries(page.map(s => [s.symbol, s]));
      setQuotes(q => ({ ...q, ...Object.fromEntries(key.split(',').map(s => [s, null])), ...found }));
      onPrices(page);
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, [key, onPrices, attempt]);
  const retry = useCallback(() => setAttempt(a => a + 1), []);
  return { quotes, offline, retry };
}

/** undefined until asked for, null when the fund didn't load. */
export type FundQuotes = Record<number, FundDetail | null | undefined>;

/** Each fund with its latest NAV and its weekly ones. A newer NAV is written into the saved portfolio, so its
 *  total stays right wherever it is shown. NAVs come once a day, so each fund is asked for once. */
export function useFunds(codes: number[]) {
  const { portfolio, update } = usePaperPortfolio();
  const [funds, setFunds] = useState<FundQuotes>({});
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(new Set<number>());
  const key = [...new Set(codes)].sort((a, b) => a - b).join(',');
  useEffect(() => {
    for (const code of key ? key.split(',').map(Number) : []) {
      if (asked.current.has(code)) continue;
      asked.current.add(code);
      api.mfFund(code).then(f => {
        if (!f) asked.current.delete(code); // so that trying again asks for it
        setFunds(x => ({ ...x, [code]: f }));
      });
    }
  }, [key, attempt]);
  useEffect(() => {
    if (!portfolio) return;
    const marked = markFunds(portfolio, funds);
    if (marked !== portfolio) update(marked);
  }, [portfolio, funds, update]);
  const retry = useCallback(() => { setFunds(x => Object.fromEntries(Object.entries(x).filter(([, f]) => f))); setAttempt(a => a + 1); }, []);
  return { funds, retry };
}

/** Whenever prices arrive: adds the splits, bonuses and dividends that are due, then sells what has fallen to its
 *  limit. Each is kept to tell the person until it is dismissed. */
export function useSafetySales() {
  const { current, update } = usePaperPortfolio();
  const [sales, setSales] = useState<SafetySale[]>([]);
  const [came, setCame] = useState<Applied[]>([]);
  const [splitOff, setSplitOff] = useState<Settled['splitOff']>([]);
  const check = useCallback(async (stocks: StockOut[]) => {
    const r = await settle(current, update, stocks);
    if (!r) return;
    setSplitOff(r.splitOff);
    if (r.came.length) setCame(xs => [...xs, ...r.came]);
    if (r.hit.length) setSales(xs => [...xs, ...r.hit.map(trade => ({ trade, name: r.names[trade.symbol] ?? trade.symbol }))]);
  }, [current, update]);
  const dismiss = useCallback((id: number) => setSales(xs => xs.filter(x => x.trade.id !== id)), []);
  const seen = useCallback(() => setCame([]), []);
  const clear = useCallback(() => { setSales([]); setCame([]); setSplitOff([]); }, []);
  return { sales, came, splitOff, check, dismiss, seen, clear };
}

/** NIFTY 50 over the same days, and the portfolio's value at each close. `nifty` is null when it didn't load. */
export function useHistory(saved: Portfolio | null, attempt: number, funds: FundQuotes) {
  const p = useMemo(() => saved && inPriceTime(saved), [saved]);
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
  const byDay = useMemo(() => (p && mine ? valueHistory(p, mine.closes, mine.nifty, new Date(),
    Object.fromEntries(Object.entries(funds).map(([code, f]) => [code, f?.weekly]))) : []), [p, mine, funds]);
  // `nifty` is undefined while it loads.
  return { nifty: mine ? mine.nifty : undefined, loading: !!p && !mine, failed: mine !== null && mine.nifty === null, benchmark: mine?.nifty && startedAt ? benchmarkSince(mine.nifty, startedAt) : null, sameDay: p && mine?.nifty ? compareSameDay(p, mine.nifty, byDay) : null, byDay };
}
