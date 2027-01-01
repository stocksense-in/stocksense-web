'use client';
// What "Check a tip" loads about one share: the company as Compare loads it, its trading figures and its dates.
import { useCallback, useEffect, useState } from 'react';
import { api, type CalendarEvent, type SmeShare, type Trading } from '@/lib/api';
import type { EtfDetail, etfReply } from '@/lib/etf';
import { todayIST } from '@/lib/calendar';
import type { Fact } from '@/lib/tipCheck';
import { loadOnce, type Company } from '../compare/useCompare';

export interface Share { company: Company; /** Null when there are none, undefined when they didn't load. */ trading: Trading | null | undefined; dates: CalendarEvent[] | null }
/** A share on NSE's SME board: a few figures, and no company page. */
export interface Small { sme: SmeShare }
/** An exchange-traded fund: no company behind it, and a page of its own. */
export interface Traded { etf: EtfDetail; facts: Fact[]; reply: ReturnType<typeof etfReply> }
type Got = Share | Small | Traded | 'unknown' | 'failed';
export type LoadedShare = Share | Small | Traded | 'unknown' | 'failed' | 'loading';

async function load(symbol: string): Promise<Got> {
  const company = await loadOnce(symbol);
  if (company === 'unknown') { 
    const etf = await api.etf(symbol);
    if (etf) {
      // Few tips are on an ETF, so what there is to say about one is fetched only then.
      const words = await import('@/lib/etf').catch(() => null);
      return words ? { etf, facts: words.etfFacts(etf), reply: words.etfReply(etf) } : 'failed';
    }
    const sme = await api.sme(symbol);
    return sme ? { sme } : 'unknown';
  }
  if (typeof company === 'string') return company;
  const has = company.detail.available.trading;
  const [trading, dates] = await Promise.all([has ? api.trading(symbol) : null, api.calendar({ symbols: symbol, from: todayIST(), limit: 10 })]);
  return { company, trading: has && !trading ? undefined : trading, dates: dates?.events ?? null };
}

export function useTip(symbol: string | null): { got: LoadedShare; retry: () => void } {
  const [state, setState] = useState<{ symbol: string; got: Got } | null>(null);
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
