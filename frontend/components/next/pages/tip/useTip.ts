'use client';
// What "Check a tip" loads about one share: the company as Compare loads it, its trading figures and its dates.
import { useCallback, useEffect, useState } from 'react';
import type { CalendarEvent, SmeShare, Trading } from '@/lib/api';
import type { Company } from '../compare/useCompare';

export interface Share { company: Company; /** Null when there are none, undefined when they didn't load. */ trading: Trading | null | undefined; dates: CalendarEvent[] | null }
/** A share on NSE's SME board: a few figures, and no company page. */
export interface Small { sme: SmeShare }
export type Got = Share | Small | 'unknown' | 'failed';
export type LoadedShare = Share | Small | 'unknown' | 'failed' | 'loading';

export function useTip(symbol: string | null): { got: LoadedShare; retry: () => void } {
  const [state, setState] = useState<{ symbol: string; got: Got } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!symbol) return;
    let alive = true;
    import('./loadShare').then(m => m.loadShare(symbol)).catch((): Got => 'failed').then(got => { if (alive) setState({ symbol, got }); });
    return () => { alive = false; };
  }, [symbol, attempt]);
  const retry = useCallback(() => { setState(null); setAttempt(a => a + 1); }, []);
  return { got: state && state.symbol === symbol ? state.got : 'loading', retry };
}
