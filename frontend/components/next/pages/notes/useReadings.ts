'use client';
// The figures behind the reasons on a "Why I bought it" note, for each company asked for: once a visit, a few at a time.
import { useCallback, useEffect, useState } from 'react';
import type { Reading } from '@/lib/notes';
import { onOtherDay } from '@/lib/pricesAsOfStore';

/** How many holdings with a note are looked up without being opened. */
export const NOTES_CHECKED = 20;

const cache = new Map<string, Promise<Reading | null>>();
onOtherDay(() => cache.clear());
function load(symbol: string): Promise<Reading | null> {
  const had = cache.get(symbol);
  if (had) return had;
  const p = import('./read').then(m => m.fetchReading(symbol)).catch(() => ({ reading: null, whole: false })).then(r => { if (!r.whole) cache.delete(symbol); return r.reading; }); // what is missing is asked for again next time
  cache.set(symbol, p);
  return p;
}

/** undefined while loading, null when the company's figures didn't load. */
export type Readings = Record<string, Reading | null | undefined>;

export function useReadings(symbols: string[]): { readings: Readings; retry: () => void } {
  const [readings, setReadings] = useState<Readings>({});
  const [attempt, setAttempt] = useState(0);
  const key = [...new Set(symbols)].sort().join(',');
  useEffect(() => {
    let alive = true;
    for (const s of key ? key.split(',') : []) load(s).then(r => { if (alive) setReadings(old => (old[s] === r ? old : { ...old, [s]: r })); });
    return () => { alive = false; };
  }, [key, attempt]);
  const retry = useCallback(() => { setReadings(old => Object.fromEntries(Object.entries(old).filter(([, r]) => r))); setAttempt(a => a + 1); }, []);
  return { readings, retry };
}
