'use client';
// "Lesson 4 of 9 · Back to the lesson": the way back for someone a lesson sent here to try something.
// The shell shows it above any page, so no page has to know about the course. The course's text only loads
// for someone who came from it.
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type ComponentType } from 'react';
import '../course.css';

/** Lessons call this ahead of time. It has to be this very import: another one gets a file of its own when the site is built. */
export const loadLessonBar = () => import('./LessonBar');
/** Without its code the page goes on, only without the bar. */
const Gone: ComponentType<{ id: string }> = () => null;
const LessonBar = dynamic(() => loadLessonBar().then(m => m.LessonBar).catch(() => Gone), { loading: () => <div className="cp-return" /> });

function Bar() {
  const params = useSearchParams();
  // Taken once: a page that rewrites its address (the stock page's tabs, a filter) shouldn't take the way back with it.
  const [id] = useState(() => (params?.get('from') === 'course' ? params.get('lesson') : null));
  return id ? <LessonBar id={id} /> : null;
}

export function BackToLesson() {
  return <Suspense fallback={null}><Bar /></Suspense>;
}
