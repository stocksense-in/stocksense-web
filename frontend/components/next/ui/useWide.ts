'use client';
import { useSyncExternalStore } from 'react';

const WIDE = '(min-width: 1024px)';
const onWide = (f: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };
/** Whether there is room for two columns. */
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
