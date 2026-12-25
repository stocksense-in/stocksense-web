'use client';
// The two courses: short lessons, each with a takeaway, something to try and three questions. The lessons and
// the progress rules are in lib/course.ts; progress is saved in this browser by lib/courseStore.ts, which the
// classic page uses too, for the first course only. The first course is also in Hindi, at /course/hi (./course/language.tsx).
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { hindiHref, lessonFromPath } from '@/lib/addresses';
import { lessonById } from '@/lib/course';
import { openedInHindi, useCourseLang } from '@/lib/courseLangStore';
import { HindiList } from './course/HindiList';
import { inHindi, useCourseText } from './course/language';
import { LessonList } from './course/LessonList';
import { LessonView } from './course/LessonView';
import './course.css';

export function CoursePage() {
  const lesson = lessonById(lessonFromPath(usePathname()) ?? '') ?? null;
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const id = lesson?.id ?? null;
  const { hindi } = useCourseText();
  const router = useRouter();

  // Links from the rest of the site lead to the English address. Someone who chose Hindi goes on to the Hindi one.
  const chosen = useCourseLang();
  const instead = !hindi && chosen === 'hi' && inHindi(lesson ?? undefined) ? hindiHref(id ?? undefined) : null;
  useEffect(() => { if (instead) router.replace(instead); }, [instead, router]);
  useEffect(() => { if (hindi) openedInHindi(); }, [hindi]);

  // Opening a lesson starts at its title; coming back to the list keeps the place the browser restores.
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    if (id) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const view = lesson ? <LessonView key={lesson.id} lesson={lesson} /> : hindi ? <HindiList /> : <LessonList />;
  return hindi ? <div ref={root} lang="hi" className="cp-hi">{view}</div> : <div ref={root}>{view}</div>;
}
