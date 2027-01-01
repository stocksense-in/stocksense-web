'use client';
// The figures behind the reasons on a "Why I bought it" note, for each company asked for: once a visit, a few at a time.
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { debtCheck, priceCheck, promoterCheck } from '@/lib/checklist';
import { growthOf } from '@/lib/compare';
import { reading, type Reading } from '@/lib/notes';
import { onOtherDay } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profileBook';

/** How many holdings with a note are looked up without being opened. */
export const NOTES_CHECKED = 20;

const cache = new Map<string, Promise<Reading | null>>();
onOtherDay(() => cache.clear());
let active = 0;
const waiting: (() => void)[] = [];
async function turn() {
  if (active >= 3) await new Promise<void>(go => waiting.push(go));
  active++;
}

async function fetchReading(symbol: string): Promise<{ reading: Reading | null; whole: boolean }> {
  await turn();
  try {
    const d = await api.stock(symbol);
    if (!d) return { reading: null, whole: false };
    const [fin, holders, dividends] = await Promise.all([
      d.available.financials ? api.financials(symbol) : null, d.available.holders ? api.holders(symbol) : null, d.available.dividends ? api.dividends(symbol) : null,
    ]);
    const lender = !!d.stock.sector && LENDERS.has(d.stock.sector);
    const i = { stock: d.stock, score: d.score, fin, holders, events: null, lender };
    return {
      reading: reading({ stock: d.stock, score: d.score, fin, holders, dividends, lender, growth: growthOf(fin, d.stock.cagr),
        checks: { debt: debtCheck(i), price: priceCheck(i), promoters: promoterCheck(holders, d.stock.promoter) } }, new Date()),
      whole: (!d.available.financials || !!fin) && (!d.available.holders || !!holders) && (!d.available.dividends || !!dividends),
    };
  } finally {
    active--;
    waiting.shift()?.();
  }
}

function load(symbol: string): Promise<Reading | null> {
  const had = cache.get(symbol);
  if (had) return had;
  const p = fetchReading(symbol).then(r => { if (!r.whole) cache.delete(symbol); return r.reading; }); // what is missing is asked for again next time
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
