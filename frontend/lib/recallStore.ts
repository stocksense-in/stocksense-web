'use client';
// Which finished lessons come back, and when, in this browser only and in step across tabs like the course. It has a key of its
// own: progress saved earlier loads as it was, and a tab still running older code can't drop this. The rules are in lib/recall.ts.
import { useEffect, useSyncExternalStore } from 'react';
import { hindiOn } from './courseLang';
import { useCourseLang } from './courseLangStore';
import { lessonsDone, useCourse } from './courseStore';
import { answered, dayOf, due, isPutOff, parseRecall, putOff, sync, type Recall } from './recall';

const KEY = 'stocksense.recall';
const EVENT = 'stocksense:recall';

let lastRaw: string | null | undefined;
let last: Recall = parseRecall(null);

function snapshot(): Recall {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last; }
  if (raw === lastRaw) return last;
  lastRaw = raw;
  last = parseRecall(raw);
  return last;
}

function save(next: Recall) {
  if (next === snapshot()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage refused: kept for this page view. A read that works but finds nothing new leaves it alone.
    try { lastRaw = localStorage.getItem(KEY); } catch { lastRaw = undefined; }
    last = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const today = () => dayOf(new Date());
/** An answer counts at once, on the day it is given. */
export const saveAnswer = (lesson: string, question: string, right: boolean) => save(answered(snapshot(), lesson, question, right, today()));
/** "Not now". Gives back how often in a row it was pressed, and a way to take this one back. */
export function saveNotNow(): { times: number; undo: () => void } {
  const before = snapshot();
  const next = putOff(before, today());
  save(next);
  return { times: next.later!.times, undo: () => save({ ...snapshot(), later: before.later }) };
}

/**
 * What is saved and the lessons due today. Null until the browser has been read, and for someone who reads the lessons in
 * Hindi: the questions are only in English. Any page that uses this also notes the lessons finished since.
 */
export function useRecall(): { saved: Recall; lessons: string[]; /** "Not now" still holds. */ putOff: boolean } | null {
  const saved = useSyncExternalStore(subscribe, snapshot, () => null);
  const first = useCourse('start').progress.done;
  const second = useCourse('after').progress.done;
  const hindi = useCourseLang() === 'hi' && hindiOn();

  // Read from the store and not from the render before the browser was read, which has no lesson done and would forget them all.
  useEffect(() => {
    if (saved && !hindi) save(sync(snapshot(), lessonsDone(), today()));
  }, [saved, first, second, hindi]);

  if (!saved || hindi) return null;
  const day = today();
  return { saved, lessons: due(saved, [...first, ...second], day), putOff: isPutOff(saved, day) };
}
