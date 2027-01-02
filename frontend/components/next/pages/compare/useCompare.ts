'use client';
// What the comparison loads: each company once, with its results, shareholding and filings, and the price
// histories for one period.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type CompanyEvents, type Financials, type History, type Holders, type StockDetail } from '@/lib/api';
import type { Check } from '@/lib/checklist';
import type { Side } from '@/lib/compare';
import { onOtherDay } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profileBook';

export type Part = 'results' | 'shareholding' | 'filings';
export interface Company {
  detail: StockDetail; fin: Financials | null; holders: Holders | null; events: CompanyEvents | null;
  /** Parts that exist but didn't load: not the same as not reported. */
  failed: Part[];
  side: Side; checks: Check[];
}
/** 'unknown': NSE lists nothing by that symbol. 'failed': it couldn't be loaded. */
export type Loaded = Company | 'unknown' | 'failed';

/** What reads a company's figures, beside the first answer it reads. Other pages look at companies with this too, often with none to look at. */
const rules = () => import('./rules');

async function load(symbol: string): Promise<Loaded> {
  const [{ checklist, sideOf, ODD }, detail] = await Promise.all([rules(), api.stock(symbol)]);
  // The API gives null both for an unknown symbol and when it is down; a search tells them apart.
  if (!detail) return (await api.search(symbol)) === null ? 'failed' : 'unknown';
  const { stock, score, available } = detail;
  const [fin, holders, events] = await Promise.all([
    available.financials ? api.financials(symbol) : null, available.holders ? api.holders(symbol) : null, available.events ? api.events(symbol) : null,
  ]);
  const failed: Part[] = [];
  if (available.financials && !fin) failed.push('results');
  if (available.holders && !holders) failed.push('shareholding');
  if (available.events && !events) failed.push('filings');
  const lender = !!stock.sector && LENDERS.has(stock.sector);
  return { detail, fin, holders, events, failed, side: sideOf({ stock, score, fin, holders, lender, oddFrom: ODD }), checks: checklist({ stock, score, fin, holders, events, lender }) };
}

// Adding a third company shouldn't fetch the first two again. Prices move, so nothing is kept for long.
const KEEP_MS = 5 * 60_000;
const cache = new Map<string, { at: number; got: Promise<Loaded> }>();
onOtherDay(() => cache.clear());
export function loadOnce(symbol: string): Promise<Loaded> {
  const had = cache.get(symbol);
  if (had && Date.now() - had.at < KEEP_MS) return had.got;
  const got = load(symbol).catch((): Loaded => 'failed');
  cache.set(symbol, { at: Date.now(), got });
  got.then(r => { if (typeof r === 'string' || r.failed.length) cache.delete(symbol); });
  return got;
}

/** Each symbol's company, undefined while it loads. */
export function useCompare(symbols: string[]) {
  const key = symbols.join(',');
  const [got, setGot] = useState<Record<string, Loaded>>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    for (const s of key ? key.split(',') : []) loadOnce(s).then(r => { if (alive) setGot(old => ({ ...old, [s]: r })); });
    return () => { alive = false; };
  }, [key, attempt]);
  const retry = useCallback(() => {
    // Only what failed goes back to loading.
    setGot(old => Object.fromEntries(Object.entries(old).filter(([, v]) => typeof v === 'object' && !v.failed.length)));
    setAttempt(a => a + 1);
  }, []);
  return { got, retry };
}

/** The companies' prices for one period; `histories` is undefined until all have answered. */
export function useHistories(symbols: string[], range: string) {
  const key = symbols.join(','), want = `${key} ${range}`;
  const [got, setGot] = useState<{ want: string; list: (History | null)[] } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(key.split(',').map(s => api.history(s, range, ctl.signal))).then(list => { if (!ctl.signal.aborted) setGot({ want: `${key} ${range}`, list }); });
    return () => ctl.abort();
  }, [key, range, attempt]);
  const mine = got?.want.startsWith(`${key} `) ? got : null; // another period of the same companies stays up while the new one loads
  return useMemo(() => ({ histories: mine?.list, shown: mine?.want.split(' ')[1], busy: got?.want !== want, retry: () => { setGot(null); setAttempt(a => a + 1); } }), [mine, got, want]);
}
