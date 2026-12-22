'use client';
// What "Check a tip" loads about one share: the company as Compare loads it, its trading figures and its dates.
import { useCallback, useEffect, useState } from 'react';
import { api, type CalendarEvent, type Trading } from '@/lib/api';
import { todayIST } from '@/lib/calendar';
import { loadOnce, type Company } from '../compare/useCompare';

export interface Share { company: Company; /** Null when there are none, undefined when they didn't load. */ trading: Trading | null | undefined; dates: CalendarEvent[] | null }
export type LoadedShare = Share | 'unknown' | 'failed' | 'loading';

async function load(symbol: string): Promise<Share | 'unknown' | 'failed'> {
  const company = await loadOnce(symbol);
  if (typeof company === 'string') return company;
  const has = company.detail.available.trading;
  const [trading, dates] = await Promise.all([has ? api.trading(symbol) : null, api.calendar({ symbols: symbol, from: todayIST(), limit: 10 })]);
  return { company, trading: has && !trading ? undefined : trading, dates: dates?.events ?? null };
}

export function useTip(symbol: string | null): { got: LoadedShare; retry: () => void } {
  const [state, setState] = useState<{ symbol: string; got: Share | 'unknown' | 'failed' } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!symbol) return;
    let alive = true;
    load(symbol).then(got => { if (alive) setState({ symbol, got }); });
    return () => { alive = false; };
  }, [symbol, attempt]);
  const retry = useCallback(() => { setState(null); setAttempt(a => a + 1); }, []);
  return { got: state && state.symbol === symbol ? state.got : 'loading', retry };
}
