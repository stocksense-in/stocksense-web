'use client';
// The course's two languages. English is what the components say by themselves; at /course/hi the server hands down the Hindi
// (app/course/hi/hindi.ts), and the same components say that instead. A line without Hindi stays English.
import { createContext, useContext, type ReactNode } from 'react';
import { hindiHref, lessonHref } from '@/lib/addresses';
import { chargesExplained, tryOf, type Lesson } from '@/lib/courseLesson';
import { englishText, fill, type CourseText, type LessonText } from '@/lib/courseLang';
import type { LessonName } from '@/lib/courseOutline';
import { pageHref } from '@/lib/nav';
import { CHARGES } from '@/lib/paperBook';
import { inHindi } from './lessonHref';

/** The lesson at a page's address, in English. The server picks it out, so that a phone isn't sent the other sixteen. */
const Given = createContext<Lesson | null>(null);
export const GivenLesson = ({ lesson, children }: { lesson: Lesson; children: ReactNode }) => <Given.Provider value={lesson}>{children}</Given.Provider>;
export const useGivenLesson = () => useContext(Given);

const Hindi = createContext<CourseText | null>(null);

/** Around a page of the course that is to be read in Hindi. */
export const CourseLanguage = ({ text, children }: { text: CourseText; children: ReactNode }) => <Hindi.Provider value={text}>{children}</Hindi.Provider>;

export { inHindi } from './lessonHref';

/** What the course's components say, in the language of the page. */
export function useCourseText() {
  const hi = useContext(Hindi);
  return {
    hindi: hi !== null,
    /** False while nobody has checked the Hindi. */
    checked: hi?.checked ?? true,
    /** A line of the page, by its English. lib/courseHindi.test.ts finds these calls by their quoted line, and wants the Hindi of each. */
    t: (line: string, vars?: Record<string, string | number>): string => fill(hi?.words[line] ?? line, vars),
    title: (l: LessonName): string => hi?.titles[l.id] ?? l.title,
    text: (l: Lesson): LessonText => (hi?.lesson?.id === l.id ? hi.lesson : englishText(l, tryOf(l), chargesExplained(CHARGES))),
    href: (l: LessonName): string => (hi && inHindi(l) ? hindiHref(l.id) : lessonHref(l.id)),
    list: hi ? hindiHref() : pageHref('course'),
  };
}
