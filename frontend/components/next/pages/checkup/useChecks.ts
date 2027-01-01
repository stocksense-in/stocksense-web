'use client';
// What the check-up loads: prices and unit values for each holding, then the site's own checks on each
// one (lib/checklist.ts for companies, the goal planner's rule for funds).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { checklist, tally, type Check } from '@/lib/checklist';
import { type EtfResult, fundKind, fundVerdict, type FundKind, type FundQuote, type FundResult, type FundVerdict, type HoldingsState, type StockResult } from '@/lib/checkup';
import { easeOf, type EtfQuote, quotesFor } from '@/lib/etfHeld';
import { loadFunds } from '@/lib/fundLoader';
import { FUND_QUERIES, MIN_PERIODS, pickFunds, SHOW } from '@/lib/funds';
import { onOtherDay } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profile';
import { whileSeen } from '@/lib/whileSeen';

const REFRESH_MS = 60_000;

// Up to four requests per company, a few companies at a time, each company once per visit.
let active = 0;
const waiting: (() => void)[] = [];
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => { active++; fn().then(resolve, reject).finally(() => { active--; waiting.shift()?.(); }); };
    if (active < 3) run(); else waiting.push(run);
  });
}
const cache = new Map<string, Promise<Check[] | null>>();
onOtherDay(() => cache.clear());
function loadChecks(symbol: string): Promise<Check[] | null> {
  const had = cache.get(symbol);
  if (had) return had;
  const p = throttled(async () => {
    const d = await api.stock(symbol);
    if (!d) return null;
    const [fin, holders, events] = await Promise.all([
      d.available.financials ? api.financials(symbol) : null,
      d.available.holders ? api.holders(symbol) : null,
      d.available.events ? api.events(symbol) : null,
    ]);
    return checklist({ stock: d.stock, score: d.score, fin, holders, events, lender: !!d.stock.sector && LENDERS.has(d.stock.sector) });
  });
  p.then(r => { if (r === null) cache.delete(symbol); });
  cache.set(symbol, p);
  return p;
}

/** `kind: null` when there is no like-for-like rule for the fund; `verdict: null` when the others didn't load. */
export interface FundCheck { kind: FundKind | null; verdict: FundVerdict | null; byCost?: boolean }

export async function checkFund(quote: FundQuote): Promise<FundCheck> {
  const kind = fundKind(quote, FUND_QUERIES);
  if (!kind) return { kind, verdict: null };
  const peers = await loadFunds(kind.query);
  if (!peers) return { kind, verdict: null };
  const all = [...peers.filter(f => f.code !== quote.code), quote];
  const ranked = pickFunds(all, kind.query, all.length);
  return { kind, verdict: fundVerdict(quote, kind, ranked, SHOW, MIN_PERIODS), byCost: ranked[0]?.byCost };
}

const unique = (xs: (string | number)[]) => [...new Set(xs)].sort().join(',');

export function useChecks(s: HoldingsState) {
  const symbols = useMemo(() => unique(s.holdings.flatMap(h => (h.kind === 'stock' ? [h.symbol] : []))), [s.holdings]);
  const codes = useMemo(() => unique(s.holdings.flatMap(h => (h.kind === 'fund' ? [h.code] : []))), [s.holdings]);
  const etfSymbols = useMemo(() => unique(s.holdings.flatMap(h => (h.kind === 'etf' ? [h.symbol] : []))), [s.holdings]);
  const [attempt, setAttempt] = useState(0);

  // undefined: not asked yet; null: asked, and there is no price.
  const [quotes, setQuotes] = useState<Record<string, StockOut | null>>({});
  const [funds, setFunds] = useState<Record<number, FundQuote | null>>({});
  const [etfs, setEtfs] = useState<Record<string, EtfQuote | null>>({});
  const [gone, setGone] = useState<Record<string, string>>({}); // an ETF that stopped trading: its last day
  const [failed, setFailed] = useState(false), [etfsFailed, setEtfsFailed] = useState(false);

  useEffect(() => {
    if (!symbols) return;
    const ctl = new AbortController();
    const load = async () => {
      const page = await api.screen({ symbols, page_size: 100 }, ctl.signal);
      if (ctl.signal.aborted) return;
      setFailed(!page);
      const got = new Map((page?.results ?? []).map(x => [x.symbol, x]));
      // A failed refresh keeps the last price.
      setQuotes(old => ({ ...old, ...Object.fromEntries(symbols.split(',').map(k => [k, got.get(k) ?? old[k] ?? null])) }));
    };
    load();
    const stop = whileSeen(load, REFRESH_MS);
    return () => { ctl.abort(); stop(); };
  }, [symbols, attempt]);

  useEffect(() => {
    if (!codes) return;
    const ctl = new AbortController();
    const list = codes.split(',').map(Number);
    Promise.all(list.map(c => api.mfFund(c, ctl.signal))).then(got => {
      if (!ctl.signal.aborted) setFunds(old => ({ ...old, ...Object.fromEntries(list.map((c, i) => [c, got[i] ?? old[c] ?? null])) }));
    });
    return () => ctl.abort();
  }, [codes, attempt]);

  // Once: their prices are the last close, as their values are.
  useEffect(() => {
    if (!etfSymbols) return;
    const ctl = new AbortController(), list = etfSymbols.split(',');
    api.etfsOf(etfSymbols, ctl.signal).then(got => {
      if (ctl.signal.aborted) return;
      setEtfsFailed(!got);
      setGone(Object.fromEntries((got?.closed ?? []).map(c => [c.symbol, c.last_day])));
      setEtfs(old => { const now = quotesFor(list, got?.etfs ?? []); return { ...old, ...Object.fromEntries(list.map(k => [k, now[k] ?? old[k] ?? null])) }; });
    });
    return () => ctl.abort();
  }, [etfSymbols, attempt]);

  // Each company's checks, as they arrive.
  const [stockChecks, setStockChecks] = useState<Record<string, Check[] | null>>({});
  useEffect(() => {
    let alive = true;
    for (const k of symbols ? symbols.split(',') : []) loadChecks(k).then(r => { if (alive) setStockChecks(old => ({ ...old, [k]: r })); });
    return () => { alive = false; };
  }, [symbols, attempt]);

  const [fundChecks, setFundChecks] = useState<Record<number, FundCheck>>({});
  useEffect(() => {
    let alive = true;
    for (const q of Object.values(funds)) if (q) checkFund(q).then(r => { if (alive) setFundChecks(old => ({ ...old, [q.code]: r })); });
    return () => { alive = false; };
  }, [funds, attempt]);

  const retry = useCallback(() => {
    // Only what failed goes back to loading.
    const clean = <T,>(old: Record<string | number, T | null>) => Object.fromEntries(Object.entries(old).filter(([, v]) => v !== null)) as Record<string | number, T | null>;
    setQuotes(clean); setFunds(clean); setStockChecks(clean); setEtfs(clean);
    setFundChecks(old => Object.fromEntries(Object.entries(old).filter(([, v]) => !v.kind || v.verdict)));
    setFailed(false); setEtfsFailed(false);
    setAttempt(a => a + 1);
  }, []);

  const pricing = s.holdings.some(h => (h.kind === 'fund' ? funds[h.code] : h.kind === 'etf' ? etfs[h.symbol] : quotes[h.symbol]) === undefined);
  const fundCodes = codes ? codes.split(',').map(Number) : [];
  const fundsFailed = fundCodes.length > 0 && fundCodes.every(c => funds[c] === null);
  const stocks: StockResult[] = [], fundResults: FundResult[] = [], etfResults: EtfResult[] = [];
  let checking = 0;
  for (const h of s.holdings) {
    if (h.kind === 'stock') {
      const list = stockChecks[h.symbol];
      if (list === undefined) checking++;
      else if (list) {
        const t = tally(list);
        stocks.push({ id: h.id, judged: list.length - t.na, failed: list.filter(c => c.status === 'fail').map(c => ({ question: c.question, reason: c.reason })) });
      }
    } else if (h.kind === 'etf') {
      const q = etfs[h.symbol];
      if (q) etfResults.push({ id: h.id, kind: q.kind, gap: q.gap, ease: easeOf(q.traded, q.quiet) });
      else if (gone[h.symbol]) etfResults.push({ id: h.id, kind: null, gap: null, ease: null, closed: gone[h.symbol] });
    } else {
      const c = fundChecks[h.code];
      if (c === undefined) { if (funds[h.code] !== null) checking++; }
      else if (c.verdict) fundResults.push({ id: h.id, passes: c.verdict.passes, miss: c.verdict.miss, beat: c.kind?.query.style === 'passive' ? null : funds[h.code]?.rolling_3y_beat_pct ?? null });
    }
  }
  return { quotes, funds, etfs, stockChecks, fundChecks, stocks, fundResults, etfResults, pricing, checking, failed: failed || fundsFailed || etfsFailed, retry };
}
export type Checks = ReturnType<typeof useChecks>;
