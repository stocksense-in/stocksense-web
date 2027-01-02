'use client';
// What they really own, valued at today's prices, for a goal that takes its figures from it. Practice
// shares are left out before anything is loaded. The sums are in lib/checkup.ts and lib/goalTrack.ts.
import { useEffect, useMemo, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { rows, type FundQuote, type Row } from '@/lib/worth';
import type { HoldingsState } from '@/lib/holdings';
import { isReal } from '@/lib/goalBook';
import { type EtfQuote, quotesFor } from '@/lib/etfHeld';
import { useHoldings } from '@/lib/holdingsStore';

type Got = { key: string; stocks: Record<string, StockOut>; funds: Record<number, FundQuote>; etfs: Record<string, EtfQuote>; failed: boolean };

export interface Owned { state: HoldingsState | null; practice: number; rows: Row[] | undefined; failed: boolean; retry: () => void }

/** Nothing is asked for until `wanted`. `rows` is undefined while prices load. */
export function useOwned(wanted: boolean): Owned {
  const { state: all } = useHoldings();
  const state = useMemo(() => (all ? { ...all, holdings: all.holdings.filter(isReal) } : null), [all]);
  const symbols = state?.holdings.flatMap(h => (h.kind === 'stock' ? [h.symbol] : [])).sort().join(',') ?? '';
  const codes = state?.holdings.flatMap(h => (h.kind === 'fund' ? [h.code] : [])).sort().join(',') ?? '';
  const units = state?.holdings.flatMap(h => (h.kind === 'etf' ? [h.symbol] : [])).sort().join(',') ?? '';
  const [attempt, setAttempt] = useState(0);
  const [got, setGot] = useState<Got | null>(null);
  const key = `${symbols}|${codes}|${units}|${attempt}`;

  useEffect(() => {
    if (!wanted || (!symbols && !codes && !units)) return;
    const ctl = new AbortController();
    const list = codes ? codes.split(',').map(Number) : [];
    Promise.all([symbols ? api.screen({ symbols, page_size: 100 }, ctl.signal) : { results: [] as StockOut[] }, Promise.all(list.map(c => api.mfFund(c, ctl.signal))), units ? api.etfsOf(units, ctl.signal) : { etfs: [] }]).then(([page, funds, got]) => {
      if (ctl.signal.aborted) return;
      setGot({
        key, failed: !page || !got || funds.some(f => !f),
        stocks: Object.fromEntries((page?.results ?? []).map(s => [s.symbol, s])),
        funds: Object.fromEntries(funds.flatMap((f, i) => (f ? [[list[i], f]] : []))),
        etfs: Object.fromEntries(Object.entries(quotesFor(units.split(','), got?.etfs ?? [])).filter((e): e is [string, EtfQuote] => !!e[1])),
      });
    });
    return () => ctl.abort();
  }, [wanted, symbols, codes, units, key]);

  const valued = useMemo(() => (!state ? undefined : !symbols && !codes && !units ? [] : got?.key === key ? rows(state, got.stocks, got.funds, got.etfs) : undefined), [state, symbols, codes, units, got, key]);
  return { state, practice: (all?.holdings.length ?? 0) - (state?.holdings.length ?? 0), rows: valued, failed: got?.key === key && got.failed, retry: () => setAttempt(a => a + 1) };
}
