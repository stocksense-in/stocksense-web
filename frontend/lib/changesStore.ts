'use client';
// When someone last looked at "What changed", and how each company's checks stood then. In this browser only, under
// its own key: nothing saved by other pages is touched. Shape and rules: lib/whatChanged.ts.
import { useSyncExternalStore } from 'react';
import { parseSaved, type Saved } from './whatChanged';

const KEY = 'stocksense.changes';
const EVENT = 'stocksense:changes';

let lastRaw: string | null | undefined;
let last: Saved | null = null;

export function savedLook(): Saved | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = parseSaved(raw, new Date());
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

export function saveLook(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private window or storage blocked: keep it for this page view
    lastRaw = null;
    last = s;
  }
  window.dispatchEvent(new Event(EVENT));
}

export const useSavedLook = (): Saved | null => useSyncExternalStore(subscribe, savedLook, () => null);
