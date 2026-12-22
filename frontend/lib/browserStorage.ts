'use client';
// Whether this browser keeps what we save. Private windows and strict settings can refuse localStorage;
// the stores then hold things only until the page is left, and the page should say so.
import { useSyncExternalStore } from 'react';

let works: boolean | undefined;

function check(): boolean {
  if (works === undefined) {
    const key = 'stocksense.check';
    try {
      localStorage.setItem(key, '1');
      localStorage.removeItem(key);
      works = true;
    } catch {
      works = false;
    }
  }
  return works;
}

const never = () => () => {};

/** True until the browser is known to refuse saving. */
export const useSavingWorks = (): boolean => useSyncExternalStore(never, check, () => true);
