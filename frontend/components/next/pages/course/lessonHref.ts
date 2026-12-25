'use client';
// Where a link to a lesson leads, by its id alone, so that a page with such a link doesn't load the lessons' texts.
import { hindiHref, lessonHref } from '@/lib/addresses';
import { hindiOn } from '@/lib/courseLang';
import { useCourseLang } from '@/lib/courseLangStore';
import { START_OUTLINE } from '@/lib/courseOutline';

/** Whether a lesson can be read in Hindi, or without one the list. */
export const inHindi = (l?: { id: string }): boolean => hindiOn() && (!l || START_OUTLINE.lessons.some(x => x.id === l.id));

/** For a link to a lesson from another page: to the language chosen in this browser. */
export function useLessonHref(): (l: { id: string }) => string {
  const lang = useCourseLang();
  return l => (lang === 'hi' && inHindi(l) ? hindiHref(l.id) : lessonHref(l.id));
}
