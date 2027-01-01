'use client';
// The companies for the part of a plan held in shares: the ones that pass the checks for these answers, for
// the sheet that explains them and the one that practises the plan. The checks are in lib/profile.ts.
import { useEffect, useMemo, useState } from 'react';
import { api, type ScreenPage, type StockOut } from '@/lib/api';
import { groupOf } from '@/lib/groups';
import { useOwned } from '@/lib/holdingsStore';
import { horizonFor, stockRhythm, type Mode } from '@/lib/invest';
import { passedOver, pick, queries, RULES, sizing, watchLeftOut, type Profile, type Risk } from '@/lib/profile';

export interface PlanStocks { amount: number; mode: Mode; risk: Risk; years: number; sectors: string[] }

/** `rows` is undefined while loading; `failed` when none of it loaded, `partial` when some of it didn't.
 *  Nothing is asked for while the amount is 0. */
export function usePlanStocks({ amount, mode, risk, years, sectors }: PlanStocks) {
  const rhythm = mode === 'monthly' ? stockRhythm(amount) : null;
  const capital = rhythm ? rhythm.perBuy * RULES[risk].holdings : amount;
  const sectorKey = sectors.join(',');
  const p: Profile = useMemo(
    () => ({ version: 1, capital, horizon: horizonFor(years), risk, sectors: sectorKey ? sectorKey.split(',') : [] }),
    [capital, years, risk, sectorKey],
  );
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<{ pages: (ScreenPage | null)[]; results: StockOut[]; missing: number; asked: number } | undefined>(undefined);
  const wanted = amount > 0;
  useEffect(() => {
    if (!wanted) return;
    const ctl = new AbortController();
    Promise.all(queries(p).map(q => api.screen(q, ctl.signal))).then(pages => {
      if (!ctl.signal.aborted) setRows({ pages, results: pages.flatMap(pg => pg?.results ?? []), missing: pages.filter(pg => pg === null).length, asked: pages.length });
    });
    return () => ctl.abort();
  }, [p, attempt, wanted]);
  const retry = () => { setRows(undefined); setAttempt(a => a + 1); };
  const { holdings, perStock } = sizing(p), owned = useOwned();
  return {
    rhythm, holdings, perStock, retry, loading: rows === undefined,
    failed: rows !== undefined && rows.missing === rows.asked, partial: rows !== undefined && rows.missing > 0,
    matches: rows ? pick(rows.results, p, holdings, { groupOf, owned, affordable: true }) : [], over: passedOver(rows?.results ?? [], p, owned), leftOut: watchLeftOut<StockOut>(rows?.pages ?? [], p),
  };
}
