'use client';
// The two courses: short lessons, each with a takeaway, something to try and three questions. The lessons are in
// lib/course.ts and the server hands down the one to show; progress is saved in this browser by lib/courseStore.ts, which the
// classic page uses too, for the first course only. The first course is also in Hindi, at /course/hi (./course/language.tsx).
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { hindiHref, RECALL_HREF } from '@/lib/addresses';
import { openedInHindi, useCourseLang } from '@/lib/courseLangStore';
import { useRecall } from '@/lib/recallStore';
import { HindiList } from './course/HindiList';
import { useGivenLesson } from './course/given';
import { inHindi, useCourseText } from './course/language';
import { LessonList } from './course/LessonList';
import { LessonView } from './course/LessonView';
import { loadBank, RecallView } from './course/RecallView';
import './course.css';

// Each address shows one of the four views, yet all are imported as they are. Next.js doesn't name what a page like this one loads with dynamic()
// in the page's HTML, so it would come late, and the offline worker, which keeps what the HTML names, wouldn't have it.
export function CoursePage() {
  const path = usePathname();
  const lesson = useGivenLesson();
  const recall = path === RECALL_HREF;
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const id = lesson?.id ?? (recall ? 'recall' : null);
  const { hindi } = useCourseText();
  const router = useRouter();

  // Links from the rest of the site lead to the English address. Someone who chose Hindi goes on to the Hindi one.
  const chosen = useCourseLang();
  const instead = !hindi && chosen === 'hi' && inHindi(lesson ?? undefined) ? hindiHref(lesson?.id) : null;
  useEffect(() => { if (instead) router.replace(instead); }, [instead, router]);
  useEffect(() => { if (hindi) openedInHindi(); }, [hindi]);

  const finished = Object.keys(useRecall()?.saved.lessons ?? {}).length > 0; // also notes a lesson on the day it is finished
  // The look back needs its questions, and they come apart from the page. Fetched here, they are kept with the lessons for when
  // there is no connection (offline/worker.js keeps what a course page loads).
  useEffect(() => { if (finished) loadBank().catch(() => {}); }, [finished]);

  // Opening a lesson starts at its title, or at the part an address names (#part-3, or #budget, which opens itself); coming back to the list keeps the place the browser restores.
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    if (id === 'taxes' && window.location.hash === '#budget') return;
    const part = /^#part-\d+$/.test(window.location.hash) ? document.getElementById(window.location.hash.slice(1)) : null;
    if (part) { part.focus({ preventScroll: true }); part.scrollIntoView({ block: 'center', behavior: 'instant' }); return; }
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    if (id) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const view = lesson ? <LessonView key={lesson.id} lesson={lesson} /> : recall ? <RecallView /> : hindi ? <HindiList /> : <LessonList />;
  return hindi ? <div ref={root} lang="hi" className="cp-hi">{view}</div> : <div ref={root}>{view}</div>;
}
