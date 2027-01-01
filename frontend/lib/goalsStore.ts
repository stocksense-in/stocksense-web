'use client';
// Goals live in this browser (localStorage) until accounts exist (M4.4), kept in step across pages
// and tabs the same way as the watchlist, the paper portfolio and the profile.
import { useCallback, useSyncExternalStore } from 'react';
import { emptyState, parse, type GoalsState } from './goalsSaved';

const KEY = 'stocksense.goals';
const EVENT = 'stocksense:goals';

let lastRaw: string | null | undefined;
let last: GoalsState | null = null;

function snapshot(): GoalsState | null {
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

function save(s: GoalsState | null) {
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

/** Saved goals (null until the first is added), a setter, and the current state for event handlers. */
export function useGoals() {
  const state = useSyncExternalStore(subscribe, snapshot, () => null);
  const update = useCallback((s: GoalsState) => save(s), []);
  const clear = useCallback(() => save(null), []);
  const current = useCallback(() => snapshot() ?? emptyState(), []);
  return { state, update, clear, current };
}
