'use client';
// The one thing the tax sketch asks for, someone's income tax slab, lives in this browser like the profile does.
import { useSyncExternalStore } from 'react';
import { todayInIndia } from './rules';
import { DEFAULT_SLAB, slabsOn } from './tax';

const KEY = 'stocksense.tax.slab';
const EVENT = 'stocksense:tax';
let unsaved: number | null = null; // private window or storage blocked: kept for this page view

function snapshot(): number {
  if (unsaved !== null) return unsaved;
  try {
    const raw = localStorage.getItem(KEY), v = Number(raw);
    return raw !== null && slabsOn(todayInIndia()).includes(v) ? v : DEFAULT_SLAB;
  } catch { return DEFAULT_SLAB; }
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => { window.removeEventListener('storage', onChange); window.removeEventListener(EVENT, onChange); };
}

function save(v: number) {
  try { localStorage.setItem(KEY, String(v)); unsaved = null; } catch { unsaved = v; }
  window.dispatchEvent(new Event(EVENT));
}

export function useSlab(): [number, (v: number) => void] {
  return [useSyncExternalStore(subscribe, snapshot, () => DEFAULT_SLAB), save];
}
