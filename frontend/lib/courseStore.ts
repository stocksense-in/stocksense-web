'use client';
// Progress through the two courses lives in this browser (localStorage) until accounts exist (M4.4), kept in
// step across pages and tabs the same way as the paper portfolio and the profile. Each course has its own key:
// the first keeps the key and shape it always had, so progress saved before the second course still counts, and a
// tab still running older code can't drop the second course's progress when it saves.
import { useSyncExternalStore } from 'react';
import { emptyProgress, OUTLINES, parseProgress, record, visit, type CourseId, type Outline, type Progress } from './courseOutline';

const KEYS: Record<CourseId, string> = { start: 'stocksense.course', after: 'stocksense.course.after' };
const EVENT = 'stocksense:course';

// The server render (and the first client render) shows a course not yet started.
const EMPTY = emptyProgress();

function makeStore(course: Outline) {
  const key = KEYS[course.id];
  let lastRaw: string | null | undefined;
  let last: Progress = EMPTY;

  const snapshot = (): Progress => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(key); } catch { return last; }
    if (raw === lastRaw) return last;
    lastRaw = raw;
    last = raw ? parseProgress(raw, course) : EMPTY;
    return last;
  };

  const save = (p: Progress | null) => {
    try {
      if (p) localStorage.setItem(key, JSON.stringify(p));
      else localStorage.removeItem(key);
    } catch {
      // private window or storage blocked: keep it for this page view
      lastRaw = undefined;
      last = p ?? EMPTY;
    }
    window.dispatchEvent(new Event(EVENT));
  };

  return {
    snapshot,
    open: (id: string) => {
      const p = snapshot();
      const next = visit(p, id, course);
      if (next !== p) save(next);
    },
    result: (id: string, correct: number) => save(record(snapshot(), id, correct, course)),
    reset: () => save(null),
  };
}

const STORES = Object.fromEntries(OUTLINES.map(c => [c.id, makeStore(c)])) as Record<CourseId, ReturnType<typeof makeStore>>;

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/** Every lesson finished, of both courses and in their order, read at this moment. */
export const lessonsDone = (): string[] => OUTLINES.flatMap(c => STORES[c.id].snapshot().done);

/** Progress through a course (the first unless told otherwise), and ways to open a lesson, record a quiz result and start over. */
export function useCourse(id: CourseId = 'start') {
  const { snapshot, open, result, reset } = STORES[id];
  const progress = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  return { progress, open, result, reset };
}
