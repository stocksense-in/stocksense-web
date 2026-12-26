'use client';
// How far this browser has got with the two rehearsals, the first order and the first SIP: all that the path asks (Home, the front page,
// the course). The whole of what is saved is in lib/firstOrderStore.ts and lib/firstSipStore.ts, which load the rehearsals' rules to read it.
import { useSyncExternalStore } from 'react';

function saved(key: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v && typeof v === 'object' ? v as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function tries(): number {
  const n = saved('stocksense.firstOrder').tries;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
const beenThrough = () => saved('stocksense.firstSip').been === true;

const EVENTS = ['storage', 'stocksense:firstOrder', 'stocksense:firstSip'];
function subscribe(onChange: () => void) {
  for (const e of EVENTS) window.addEventListener(e, onChange);
  return () => { for (const e of EVENTS) window.removeEventListener(e, onChange); };
}

/** Rehearsals of a first order that were finished. */
export const useOrderTries = (): number => useSyncExternalStore(subscribe, tries, () => 0);
/** Whether a first SIP was ever rehearsed to the end. */
export const useSipRehearsed = (): boolean => useSyncExternalStore(subscribe, beenThrough, () => false);
