'use client';
// The funds that pass for each part of a plan, and what to know of one's minimum. The sheet that lists them is FundSheet.tsx.
import { useEffect, useState } from 'react';
import { loadFunds } from '@/lib/fundLoader';
import { FUND_QUERIES, overMinimum, picksFor, type Fund as FundData, type Pick } from '@/lib/funds';
import type { Mode } from '@/lib/invest';
import { rupees } from './basics';

/** What to know about a fund's minimum before putting `amount` in it; null when it takes that much. AMFI's list has the
 *  minimum for a one-time purchase only, so a monthly amount below it may still be fine. */
export function minimumNote(fund: FundData, amount: number, mode: Mode): string | null {
  if (fund.min_investment === null) return 'We don’t have its minimum. Check it with the fund house first.';
  const min = overMinimum(fund, amount);
  if (min === null) return null;
  return mode === 'monthly' ? `Needs ${rupees(min)} or more as a one-time purchase. A SIP can often start lower: check with the fund house.`
    : `Needs ${rupees(min)} or more to start. This part can wait and be added with your next amount.`;
}

/** The funds that pass for each kind and take its amount, ready to choose from; `dearer` counts those that pass but ask for
 *  more. undefined while loading; a kind is null when its funds didn't load. */
export function usePicks(parts: { kind: string; amount?: number }[]): { picks: Record<string, Pick[] | null> | undefined; dearer: Record<string, number>; failed: boolean; retry: () => void } {
  const key = parts.map(p => p.kind).join('|');
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Record<string, FundData[] | null> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    Promise.all(key.split('|').map(async kind => {
      const q = FUND_QUERIES[kind];
      return [kind, q ? await loadFunds(q) : null] as const;
    })).then(all => { if (alive) setLoaded(Object.fromEntries(all)); });
    return () => { alive = false; };
  }, [key, attempt]);
  const retry = () => { setLoaded(undefined); setAttempt(a => a + 1); };
  const found = parts.filter(p => loaded?.[p.kind]).map(p => [p.kind, picksFor(loaded![p.kind]!, FUND_QUERIES[p.kind], p.amount)] as const);
  return {
    picks: loaded && { ...Object.fromEntries(Object.keys(loaded).filter(k => !loaded[k]).map(k => [k, null])), ...Object.fromEntries(found.map(([k, f]) => [k, f.picks])) },
    dearer: Object.fromEntries(found.map(([k, f]) => [k, f.dearer])),
    failed: loaded !== undefined && Object.values(loaded).some(f => f === null), retry,
  };
}
