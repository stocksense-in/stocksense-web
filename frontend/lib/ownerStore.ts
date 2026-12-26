'use client';
// Which path Home shows, for someone who owns shares already, lives in this browser (localStorage), in step across tabs the same way as the course.
import { useSyncExternalStore } from 'react';
import { choosePath, emptyOwner, isEmpty, parseOwner, saw, type OwnerState, type Seen } from './owner';

const KEY = 'stocksense.owner';
const EVENT = 'stocksense:owner';
const EMPTY = emptyOwner();

let lastRaw: string | null | undefined;
let last: OwnerState = EMPTY;

function snapshot(): OwnerState {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = raw ? parseOwner(raw) : EMPTY;
  return last;
}

function change(to: (s: OwnerState) => OwnerState) {
  const before = snapshot(), next = to(before);
  if (next === before) return;
  try {
    if (isEmpty(next)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
    lastRaw = undefined; // read again, even when what was only in memory has just been taken back
  } catch {
    // Storage refused: kept for this page view. A read that works but finds nothing new leaves it alone.
    try { lastRaw = localStorage.getItem(KEY); } catch { lastRaw = undefined; }
    last = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export const useOwner = (): OwnerState => useSyncExternalStore(subscribe, snapshot, () => EMPTY);
export const setOwnerPath = (owner: boolean, shares: number) => change(s => choosePath(s, owner, shares));
/** Called by the page that shows it, once it really is on screen. */
export const markSeen = (what: Seen) => change(s => saw(s, what));
