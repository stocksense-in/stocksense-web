'use client';
// What this browser remembers about copies of itself (lib/savedCopy.ts), in step across tabs the same way as the course. It is no part of a copy.
// The rules are in lib/copyNote.ts, apart from the copy's own, which load every saved thing's reader.
import { useSyncExternalStore } from 'react';
import { parseNote, type CopyNote } from './copyNote';

const KEY = 'stocksense.copy';
const EVENT = 'stocksense:copy';
const EMPTY: CopyNote = { v: 1 };

let lastRaw: string | null | undefined;
let last: CopyNote = EMPTY;

function snapshot(): CopyNote {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = parseNote(raw);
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

export function noteCopy(more: Partial<CopyNote>) {
  const next = { ...snapshot(), ...more };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage refused: kept for this page view. A read that works but finds nothing new leaves it alone.
    try { lastRaw = localStorage.getItem(KEY); } catch { lastRaw = undefined; }
    last = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Null until the browser has been read. */
export const useCopyNote = (): CopyNote | null => useSyncExternalStore(subscribe, snapshot, () => null);
