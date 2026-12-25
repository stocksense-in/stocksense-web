'use client';
// The language chosen for the lessons, kept in this browser. Progress is the same in both: it is saved by lesson, not by language.
import { useSyncExternalStore } from 'react';
import { parseLang, type CourseLang } from './courseLang';

const KEY = 'stocksense.course.lang';
const EVENT = 'stocksense:course-lang';
let memory: CourseLang | null = null; // while the browser refuses to save

const read = (): CourseLang | null => {
  try { return parseLang(localStorage.getItem(KEY)) ?? memory; } catch { return memory; }
};

export function chooseLang(lang: CourseLang) {
  memory = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* lasts for this page view */ }
  window.dispatchEvent(new Event(EVENT));
}

/** Opening a lesson at its Hindi address counts as choosing Hindi, unless a choice was made before. */
export function openedInHindi() {
  if (!read()) chooseLang('hi');
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/** Null until a language is chosen, and on the server. */
export const useCourseLang = (): CourseLang | null => useSyncExternalStore(subscribe, read, () => null);
