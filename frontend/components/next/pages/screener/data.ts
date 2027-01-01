'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, type ScreenPage, type ScreenQuery, type SectorOption } from '@/lib/api';
import { LENDERS } from '@/lib/profileBook';
import type { Screen } from '@/lib/screens';

export const PAGE_SIZE = 25;

/** A screen as the API takes it. */
export function asQuery({ filters: f, sort, order }: Screen, page = 1, size = PAGE_SIZE): ScreenQuery {
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
  return {
    sector: f.sector || undefined, cap: f.cap || undefined, min_score: num(f.min_score), max_pe: num(f.max_pe), min_roe: num(f.min_roe), max_de: num(f.max_de),
    insiders: f.insiders || undefined, red_flags: f.red_flags || undefined, funds: f.funds || undefined, pledges: f.pledges || undefined, watch: f.watch || undefined,
    sort, order, page, page_size: size,
  };
}

/** The companies for a query. While a changed query loads, `data` is still the last answer; null means it failed. */
export function useCompanies(query: ScreenQuery | null, wait = 0) {
  const key = query && JSON.stringify(query);
  const [got, setGot] = useState<{ key: string; data: ScreenPage | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const load = () => { api.screen(JSON.parse(key) as ScreenQuery, ctl.signal).then(data => { if (!ctl.signal.aborted) setGot({ key, data }); }); };
    const t = wait ? setTimeout(load, wait) : undefined;
    if (!wait) load();
    return () => { clearTimeout(t); ctl.abort(); };
  }, [key, attempt, wait]);
  return { data: got?.data, loading: got?.key !== key, retry: () => { setGot(null); setAttempt(a => a + 1); } };
}

/** Every sector: undefined while loading, null when they couldn't be loaded. */
export function useSectors(): SectorOption[] | null | undefined {
  const [sectors, setSectors] = useState<SectorOption[] | null>();
  useEffect(() => {
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (!ctl.signal.aborted) setSectors(s); });
    return () => ctl.abort();
  }, []);
  return sectors;
}

export type Typical = { group: string } & Partial<Record<'pe' | 'roe' | 'de', string>>;

/** Where half the companies in a sector sit (or half of all companies, with no sector), for the filters' hints. */
export function useTypical(sector: string): Typical | null {
  const key = sector || 'general';
  const [got, setGot] = useState<{ key: string; typical: Typical } | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    api.learn(key, ctl.signal).then(d => {
      if (ctl.signal.aborted || !d) return;
      const range = (m: string) => d.metrics.find(x => x.metric === m)?.peers?.typical_range ?? undefined;
      setGot({ key, typical: { group: sector ? d.sector_label : 'all NSE companies', pe: range('pe'), roe: range('roe'), de: LENDERS.has(sector) ? undefined : range('de') } });
    });
    return () => ctl.abort();
  }, [key, sector]);
  return got?.key === key ? got.typical : null;
}

/** True once something has been loading for five seconds. */
export function useSlow(loading: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setSlow(true), 5000);
    return () => { clearTimeout(t); setSlow(false); };
  }, [loading]);
  return loading && slow;
}

const WIDE = '(min-width: 1024px)';
const onWide = (f: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };
/** Whether there is room for a table and a side panel. */
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
