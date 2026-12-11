'use client';
// Saved screener screens live in this browser (localStorage) until accounts exist (M4.4), kept in
// step across components and tabs the same way as the watchlist and the paper portfolio.
import { useCallback, useSyncExternalStore } from 'react';
import { addScreen, parseScreens, removeScreen, renameScreen, type SavedScreen, type ScreensResult } from './screens';

const KEY = 'stocksense.screens';
const EVENT = 'stocksense:screens';
const EMPTY: SavedScreen[] = [];

let lastRaw: string | null | undefined;
let last: SavedScreen[] = EMPTY;

function snapshot(): SavedScreen[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = parseScreens(raw);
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

function save(list: SavedScreen[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // private window or storage blocked: keep them for this page view
    lastRaw = undefined;
    last = list;
  }
  window.dispatchEvent(new Event(EVENT));
}

const commit = (r: ScreensResult): ScreensResult => { if (r.ok) save(r.list); return r; };

/** Saved screens, and ways to save (or overwrite) one by name, rename one and delete one. */
export function useScreens() {
  const screens = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const add = useCallback((name: string, query: string) => commit(addScreen(snapshot(), name, query)), []);
  const rename = useCallback((from: string, to: string) => commit(renameScreen(snapshot(), from, to)), []);
  const remove = useCallback((name: string) => save(removeScreen(snapshot(), name)), []);
  return { screens, add, rename, remove };
}
