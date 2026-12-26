'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { loadHolidays } from '@/lib/holidays';
import { marketStatus, parseTime, type MarketStatus } from '@/lib/market';
import { lateStatus } from '@/lib/pricesAsOf';
import { onOtherDay, useLate } from '@/lib/pricesAsOfStore';
import { whileSeen } from '@/lib/whileSeen';

const REFRESH_MS = 5 * 60_000;
const EVENT = 'stocksense:asof';

// Kept outside React: every page has its own shell, and the time shouldn't blink on each navigation.
let asOf: string | null = null;
let fetched = 0;
onOtherDay(() => { fetched = 0; });

async function load() {
  if (Date.now() - fetched < REFRESH_MS) return;
  fetched = Date.now();
  const [quotes] = await Promise.all([api.indices(), loadHolidays()]);
  if (!quotes) { fetched = 0; return; }
  const time = (s: string | null) => parseTime(s)?.getTime() ?? 0;
  asOf = quotes.map(q => q.updated_at).reduce<string | null>((a, b) => (time(b) > time(a) ? b : a), null);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const t = setInterval(onChange, 20_000);
  window.addEventListener(EVENT, onChange);
  return () => { clearInterval(t); window.removeEventListener(EVENT, onChange); };
}

/** Whether NSE is trading and when the prices were taken; null on the server and while hydrating. */
export function useMarketStatus(): MarketStatus | null {
  const key = useSyncExternalStore(subscribe, () => `${Math.floor(Date.now() / 60_000)}|${asOf ?? ''}`, () => '');
  useEffect(() => {
    load();
    return whileSeen(load, 60_000);
  }, []);
  const late = useLate();
  if (!key) return null;
  if (late) return lateStatus(late);
  const [minute, at] = key.split('|');
  return marketStatus(new Date(Number(minute) * 60_000), at || null);
}
