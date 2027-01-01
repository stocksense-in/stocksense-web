'use client';
// How many tips were checked in this browser, to offer the home screen to somebody who gets them often and to nobody else. Only the number is kept.
import { useEffect, useState } from 'react';
import { MOST_COUNTED, tipsBefore } from './tipCount';

const KEY = 'stocksense.tips';
const count = (): number => { try { return tipsBefore(localStorage.getItem(KEY)); } catch { return 0; } };

/** `checking`: a tip of their own is being looked at. Gives how many they had checked before it. */
export function useTipsBefore(checking: boolean): number {
  const [before, setBefore] = useState(0);
  useEffect(() => {
    if (!checking) return;
    const n = count();
    try { localStorage.setItem(KEY, String(Math.min(n + 1, MOST_COUNTED))); } catch { /* then it is never offered */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser is asked once for each tip, not at every look
    setBefore(n);
  }, [checking]);
  return before;
}
