'use client';
import { useCallback, useEffect, useState } from 'react';

/** Loads once: undefined while loading, null when it failed. `load` must keep its identity between renders. */
export function useLoaded<T>(load: (signal: AbortSignal) => Promise<T | null>): [T | null | undefined, () => void] {
  const [data, setData] = useState<T | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    load(ctl.signal).then(r => { if (!ctl.signal.aborted) setData(r); });
    return () => ctl.abort();
  }, [load, attempt]);
  const retry = useCallback(() => { setData(undefined); setAttempt(a => a + 1); }, []);
  return [data, retry];
}
