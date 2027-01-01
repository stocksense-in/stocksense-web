'use client';
// The investment profile lives in this browser (localStorage) until accounts exist (M4.4), kept in
// step across pages and tabs the same way as the watchlist and the paper portfolio.
import { useCallback, useSyncExternalStore } from 'react';
import { parse, type Profile } from './profileBook';

const KEY = 'stocksense.profile';
const EVENT = 'stocksense:profile';

let lastRaw: string | null | undefined;
let last: Profile | null = null;

function snapshot(): Profile | null {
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

function save(p: Profile | null) {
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

/** The saved profile (null until one is saved), a setter, and a way to clear it. */
export function useProfile() {
  const profile = useSyncExternalStore(subscribe, snapshot, () => null);
  const update = useCallback((p: Profile) => save(p), []);
  const clear = useCallback(() => save(null), []);
  return { profile, update, clear };
}
