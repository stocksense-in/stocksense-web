'use client';
// The paper portfolio lives in this browser (localStorage) until accounts exist (M4.4), kept in
// step across components and tabs the same way as the watchlist.
import { useCallback, useSyncExternalStore } from 'react';
import { newPortfolio, parse, type Portfolio } from './paperBook';

const KEY = 'stocksense.paper';
const EVENT = 'stocksense:paper';

let lastRaw: string | null | undefined;
let last: Portfolio | null = null;

function snapshot(): Portfolio | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = parse(raw);
  return last;
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function save(p: Portfolio | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {
    // private window or storage blocked: keep it for this page view
    lastRaw = undefined;
    last = p;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The saved portfolio (null until the first trade), a setter, and a reset. */
export function usePaperPortfolio() {
  const portfolio = useSyncExternalStore(subscribe, snapshot, () => null);
  const update = useCallback((p: Portfolio) => save(p), []);
  const reset = useCallback(() => save(null), []);
  const current = useCallback(() => snapshot() ?? newPortfolio(new Date()), []);
  return { portfolio, update, reset, current };
}
