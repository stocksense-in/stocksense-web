'use client';
// Loads what "What changed" is worked out from. The quick look (Home) makes three requests for everything at once.
// The full page adds each company's own data, for a bounded number of companies, a few at a time.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { api, type Alerts, type Calendar, type History, type StockOut } from '@/lib/api';
import { useSavedLook } from '@/lib/changesStore';
import { useHoldings } from '@/lib/holdingsStore';
import type { NavPoint } from '@/lib/mf';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useWatchlist } from '@/lib/watchlist';
import { addDays, AHEAD_DAYS, baseOf, closesByDay, collect, dayIST, MAX_DAYS, moveSince, samePeriod, shortName, whatChanged, type Close, type CompanyData, type FundData, type Mine } from '@/lib/whatChanged';
import { checkFund } from '../checkup/useChecks';
import { loadOnce } from '../compare/useCompare';

export const FULL_COMPANIES = 20; // up to six requests each
export const FULL_FUNDS = 10;

interface FundLoaded extends FundData { weekly: NavPoint[]; navDate: string }
interface Got {
  key: string; now: Date;
  names: Record<string, string> | null;
  stocks: StockOut[];
  alerts: Alerts | null; calendar: Calendar | null; nifty: History | null;
  companies: Record<string, CompanyData & { closes: Close[] }>; funds: Record<number, FundLoaded>;
  unknown: string[]; failed: string[]; noPrices: string[];
}

/** Runs `each` over a list, three at a time. */
async function few<T>(xs: T[], each: (x: T) => Promise<void>): Promise<void> {
  const left = [...xs];
  await Promise.all([0, 1, 2].map(async () => { for (let x = left.shift(); x !== undefined; x = left.shift()) await each(x); }));
}

async function load(mine: Mine, full: boolean, key: string, signal: AbortSignal): Promise<Got> {
  const now = new Date(), today = dayIST(now), symbols = mine.companies.map(c => c.symbol).join(',');
  const got: Got = { key, now, names: null, stocks: [], alerts: null, calendar: null, nifty: null, companies: {}, funds: {}, unknown: [], failed: [], noPrices: [] };
  const bulk = symbols ? Promise.all([
    api.alerts({ symbols, days: 30, limit: 1000 }, signal), api.calendar({ symbols, from: addDays(today, -MAX_DAYS), to: addDays(today, AHEAD_DAYS), limit: 1000 }, signal),
    api.screen({ symbols, page_size: 100 }, signal), full ? api.history('NIFTY50', '6mo', signal) : null,
  ]).then(([alerts, calendar, page, nifty]) => {
    Object.assign(got, { alerts, calendar, nifty });
    if (page) got.stocks = page.results;
    if (page) got.names = Object.fromEntries(page.results.flatMap(s => (s.name ? [[s.symbol, s.name]] : [])));
  }) : null;
  if (!full) { await bulk; return got; }

  await bulk;
  // When nothing at all answered, asking twenty more times won't help.
  if (symbols && !got.alerts && !got.calendar && !got.names) { got.failed = mine.companies.map(c => c.symbol); if (!mine.funds.length) return got; }
  else await few(mine.companies.slice(0, FULL_COMPANIES), async c => {
    if (signal.aborted) return;
    const [r, history] = await Promise.all([loadOnce(c.symbol), api.history(c.symbol, '6mo', signal)]);
    if (r === 'unknown') { got.unknown.push(c.symbol); return; }
    if (r === 'failed') { got.failed.push(c.symbol); return; }
    const dividends = r.detail.available.dividends ? await api.dividends(c.symbol, signal) : null;
    if (r.failed.length || (r.detail.available.dividends && !dividends)) got.failed.push(c.symbol);
    if (!history) got.noPrices.push(c.symbol);
    got.companies[c.symbol] = {
      name: r.detail.stock.name, fin: r.fin, dividends, filings: r.events?.announcements, quarters: r.holders?.quarters,
      checks: r.failed.length ? undefined : r.checks, closes: closesByDay(history?.points ?? []),
    };
  });
  await few(mine.funds.slice(0, FULL_FUNDS), async f => {
    if (signal.aborted) return;
    const d = await api.mfFund(f.code, signal);
    if (!d) { got.failed.push(f.name); return; }
    const { verdict } = await checkFund(d);
    // "Too new to judge" isn't a failed check.
    got.funds[f.code] = { weekly: d.weekly, navDate: d.nav_date, rule: verdict && verdict.miss !== 'new' ? { passes: verdict.passes, why: verdict.why } : undefined };
  });
  return got;
}

const never = () => () => {};

export function useChanges(full: boolean) {
  const mounted = useSyncExternalStore(never, () => true, () => false); // what is saved is only known in the browser
  const { portfolio } = usePaperPortfolio();
  const { state: holdings } = useHoldings();
  const { list } = useWatchlist();
  const saved = useSavedLook();
  const mine = useMemo(() => collect(portfolio, holdings, list), [portfolio, holdings, list]);
  const key = `${mine.companies.map(c => c.symbol)}|${mine.funds.map(f => f.code)}`;
  const empty = key === '|';

  const [got, setGot] = useState<Got | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!mounted || empty) return;
    const ctl = new AbortController();
    load(mine, full, key, ctl.signal).then(r => { if (!ctl.signal.aborted) setGot(r); });
    return () => ctl.abort();
    // `mine` is a new object when a quantity or price changes; only who is on the list matters here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, empty, full, key, attempt]);
  const retry = useCallback(() => { setGot(null); setAttempt(a => a + 1); }, []);

  const ready = got?.key === key ? got : null;
  const base = useMemo(() => (ready ? baseOf(saved, ready.now) : null), [saved, ready]);
  const view = useMemo(() => {
    if (!ready) return null;
    const named: Mine = { ...mine, companies: mine.companies.map(c => ({ ...c, name: c.name ?? ready.names?.[c.symbol] ?? null })) };
    const changes = whatChanged({ mine: named, now: ready.now, base, alerts: ready.alerts?.alerts ?? null, calendar: ready.calendar?.events ?? null, companies: ready.companies, funds: ready.funds });
    const { since } = changes.span;
    // A split or bonus resets the price, so its change isn't what an owner gained or lost.
    const priced = named.companies.filter(c => ready.companies[c.symbol] && !changes.repriced.includes(c.symbol) && !ready.noPrices.includes(c.symbol))
      .map(c => ({ key: c.symbol, name: shortName(ready.companies[c.symbol].name ?? c.name ?? c.symbol), closes: ready.companies[c.symbol].closes }));
    const prices = samePeriod(priced, closesByDay(ready.nifty?.points ?? []), since);
    const funds = named.funds.flatMap(f => {
      const m = moveSince((ready.funds[f.code]?.weekly ?? []).map(p => ({ day: p.date, value: p.nav })), since);
      return m ? [{ key: String(f.code), name: f.name, ...m }] : [];
    });
    return { changes, prices, funds };
  }, [ready, base, mine]);

  // Nothing answered at all, as opposed to a source or a company missing.
  const down = !!ready && (!mine.companies.length || (!ready.alerts && !ready.calendar && !ready.names)) && !Object.keys(ready.companies).length && !Object.keys(ready.funds).length;
  return { mounted, empty, mine, saved, base, got: ready, view, down, retry };
}
export type ChangesState = ReturnType<typeof useChanges>;
