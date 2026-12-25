'use client';
// The last thing the API said about how old its prices are (lib/pricesAsOf.ts). lib/api.ts passes on every answer.
import { useSyncExternalStore } from 'react';
import { readLate, sameDay, type Late } from './pricesAsOf';

// Only for what is on screen before the API has answered, or while it is down. The API decides: it doesn't turn anything on.
const START: Late | null = /^(1|true|yes|on)$/i.test(process.env.NEXT_PUBLIC_DELAYED_PRICES ?? '') ? { day: null, shares: null, waiting: true } : null;

let late = START;
const listeners = new Set<() => void>();

// The day changes when the delayed prices move on, and when the switch is turned on or off. A browser can then still hold
// answers from the day before, and a page made of both would put the wrong day on a price. So an answer that names another
// day is asked for again past the browser's copies (lib/api.ts). If the day really changed, nothing kept is used any more
// and the pages are drawn again.
let answered = false;
let fresh = false;
let turn = 0;
let turnedAt = -Infinity;
const forget = new Set<() => void>();

/** This answer's prices are from another day than the last one's. */
export const otherDay = (header: string | null): boolean => answered && !sameDay(readLate(header), late);
/** How to ask: past the browser's copies once the day has changed. */
export const howToAsk = (): RequestCache => (fresh ? 'reload' : 'default');
/** For answers a module keeps for the visit: `clear` runs when the day changes. */
export function onOtherDay(clear: () => void): void { forget.add(clear); }

export function heard(header: string | null): void {
  const next = readLate(header);
  if (otherDay(header)) {
    fresh = true;
    // Once a minute at most, in case something on the way keeps giving out both days.
    if (Date.now() - turnedAt > 60_000) { turnedAt = Date.now(); turn += 1; forget.forEach(f => f()); }
  } else if (answered) return;
  answered = true;
  late = next;
  listeners.forEach(f => f());
}

export const currentLate = (): Late | null => late;

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** A key for the pages: another number draws them again, with new answers. */
export const useTurn = (): number => useSyncExternalStore(subscribe, () => turn, () => 0);

/** Null when prices are current. */
export const useLate = (): Late | null => useSyncExternalStore(subscribe, currentLate, () => START);
