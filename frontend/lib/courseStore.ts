'use client';
// Progress through the start-here course lives in this browser (localStorage) until accounts exist
// (M4.4), kept in step across pages and tabs the same way as the paper portfolio and the profile.
import { useCallback, useSyncExternalStore } from 'react';
import { emptyProgress, parseProgress, record, visit, type Progress } from './course';

const KEY = 'stocksense.course';
const EVENT = 'stocksense:course';

// The server render (and the first client render) shows a course not yet started.
const EMPTY = emptyProgress();

let lastRaw: string | null | undefined;
let last: Progress = EMPTY;

function snapshot(): Progress {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = raw ? parseProgress(raw) : EMPTY;
  return last;
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function save(p: Progress | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {
    // private window or storage blocked: keep it for this page view
    lastRaw = undefined;
    last = p ?? EMPTY;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Course progress, and ways to open a lesson, record a quiz result and start over. */
export function useCourse() {
  const progress = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const open = useCallback((id: string) => {
    const p = snapshot();
    const next = visit(p, id);
    if (next !== p) save(next);
  }, []);
  const result = useCallback((id: string, correct: number) => save(record(snapshot(), id, correct)), []);
  const reset = useCallback(() => save(null), []);
  return { progress, open, result, reset };
}
