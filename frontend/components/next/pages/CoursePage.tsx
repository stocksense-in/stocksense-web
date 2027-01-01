'use client';
// The two courses: short lessons, each with a takeaway, something to try and three questions. The lessons are in
// lib/course.ts and the server hands down the one to show; progress is saved in this browser by lib/courseStore.ts, which the
// classic page uses too, for the first course only. The first course is also in Hindi, at /course/hi (./course/language.tsx).
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { hindiHref, RECALL_HREF } from '@/lib/addresses';
import { openedInHindi, useCourseLang } from '@/lib/courseLangStore';
import { useRecall } from '@/lib/recallStore';
import { useLater } from '../ui/later';
import { inHindi, useCourseText, useGivenLesson } from './course/language';
import './course.css';

// Each address shows one of these, and its HTML names that one's code.
const loadLesson = () => import('./course/LessonView'), loadRecall = () => import('./course/RecallView');
const LessonView = dynamic(() => loadLesson().then(m => m.LessonView));
const RecallView = dynamic(() => loadRecall().then(m => m.RecallView));
const LessonList = dynamic(() => import('./course/LessonList').then(m => m.LessonList));
const HindiList = dynamic(() => import('./course/HindiList').then(m => m.HindiList));
const lessonAhead = () => { loadLesson().catch(() => {}); };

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
  useEffect(() => { if (finished) loadRecall().then(m => m.loadBank()).catch(() => {}); }, [finished]);
  useLater(lessonAhead); // from the list, a lesson then opens without waiting for its page's code

  // Opening a lesson starts at its title, or at the part an address names (#part-3); coming back to the list keeps the place the browser restores.
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    const part = /^#part-\d+$/.test(window.location.hash) ? document.getElementById(window.location.hash.slice(1)) : null;
    if (part) { part.focus({ preventScroll: true }); part.scrollIntoView({ block: 'center', behavior: 'instant' }); return; }
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    if (id) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const view = lesson ? <LessonView key={lesson.id} lesson={lesson} /> : recall ? <RecallView /> : hindi ? <HindiList /> : <LessonList />;
  return hindi ? <div ref={root} lang="hi" className="cp-hi">{view}</div> : <div ref={root}>{view}</div>;
}
