'use client';
// Rehearsals on /first-order, and the list for real money, live in this browser (localStorage), in step across tabs the same way as the course.
import { useCallback, useSyncExternalStore } from 'react';
import { emptySaved, parseSaved, type Saved } from './firstOrder';

const KEY = 'stocksense.firstOrder';
const EVENT = 'stocksense:firstOrder';
const EMPTY = emptySaved();

let lastRaw: string | null | undefined;
let last: Saved = EMPTY;

function snapshot(): Saved {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = raw ? parseSaved(raw) : EMPTY;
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

/** What is saved, null until the browser has been read, and a way to change it. */
export function useFirstOrder(): [Saved | null, (change: (s: Saved) => Saved) => void] {
  const saved = useSyncExternalStore(subscribe, snapshot, () => null);
  const update = useCallback((change: (s: Saved) => Saved) => {
    const next = change(snapshot());
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage refused: kept for this page view. A read that works but finds nothing new leaves it alone.
      try { lastRaw = localStorage.getItem(KEY); } catch { lastRaw = undefined; }
      last = next;
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [saved, update];
}
