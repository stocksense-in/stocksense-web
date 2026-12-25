'use client';
// How many rehearsals of a first order this browser has finished: all that Home and the front page ask. The whole of what is saved is in
// lib/firstOrderStore.ts, which has to load the rehearsal's rules to read it.
import { useSyncExternalStore } from 'react';

function tries(): number {
  try {
    const n = (JSON.parse(localStorage.getItem('stocksense.firstOrder') ?? 'null') as { tries?: unknown } | null)?.tries;
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

export const useRehearsals = (): number => useSyncExternalStore(subscribe, tries, () => 0);
