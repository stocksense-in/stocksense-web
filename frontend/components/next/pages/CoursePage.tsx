'use client';
// The two courses: short lessons, each with a takeaway, something to try and three questions. The lessons and
// the progress rules are in lib/course.ts; progress is saved in this browser by lib/courseStore.ts, which the
// classic page uses too, for the first course only.
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { lessonFromPath } from '@/lib/addresses';
import { lessonById } from '@/lib/course';
import { LessonList } from './course/LessonList';
import { LessonView } from './course/LessonView';
import './course.css';

export function CoursePage() {
  const lesson = lessonById(lessonFromPath(usePathname()) ?? '') ?? null;
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const id = lesson?.id ?? null;

  // Opening a lesson starts at its title; coming back to the list keeps the place the browser restores.
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    if (id) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  return <div ref={root}>{lesson ? <LessonView key={lesson.id} lesson={lesson} /> : <LessonList />}</div>;
}
