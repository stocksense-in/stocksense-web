'use client';
// The last thing the API said about how old its prices are (lib/pricesAsOf.ts). lib/api.ts passes on every answer.
import { useSyncExternalStore } from 'react';
import { readLate, type Late } from './pricesAsOf';

// Only for what is on screen before the API has answered, or while it is down. The API decides: it doesn't turn anything on.
const START: Late | null = /^(1|true|yes|on)$/i.test(process.env.NEXT_PUBLIC_DELAYED_PRICES ?? '') ? { day: null, shares: null, waiting: true } : null;

let late = START;
const listeners = new Set<() => void>();

export function heard(header: string | null): void {
  const next = readLate(header);
  if (next?.day === late?.day && next?.shares === late?.shares && !next === !late && !late?.waiting) return;
  late = next;
  listeners.forEach(f => f());
}

export const currentLate = (): Late | null => late;

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** Null when prices are current. */
export const useLate = (): Late | null => useSyncExternalStore(subscribe, currentLate, () => START);
