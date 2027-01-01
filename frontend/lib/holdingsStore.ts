'use client';
// What someone already owns, for the portfolio check-up, lives in this browser (localStorage) until
// accounts exist (M4.4), kept in step across pages and tabs the same way as goals and the profile.
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { emptyHoldings, parse, type HoldingsState } from './holdings';

const KEY = 'stocksense.holdings';
const EVENT = 'stocksense:holdings';

let lastRaw: string | null | undefined;
let last: HoldingsState | null = null;

function snapshot(): HoldingsState | null {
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

function save(s: HoldingsState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // private window or storage blocked: keep it for this page view
    lastRaw = undefined;
    last = s;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Symbols of the shares they say they own, bought for real: no list suggests those again. */
export function useOwned(): ReadonlySet<string> {
  const state = useSyncExternalStore(subscribe, snapshot, () => null);
  return useMemo(() => new Set((state?.holdings ?? []).flatMap(h => (h.kind === 'stock' && h.from !== 'paper' ? [h.symbol] : []))), [state]);
}

/** Saved holdings (null until the first is added), a setter, a reset, and the current state for event handlers. */
export function useHoldings() {
  const state = useSyncExternalStore(subscribe, snapshot, () => null);
  const update = useCallback((s: HoldingsState) => save(s), []);
  const clear = useCallback(() => save(null), []);
  const current = useCallback(() => snapshot() ?? emptyHoldings(), []);
  return { state, update, clear, current };
}
