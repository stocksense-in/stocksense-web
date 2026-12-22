'use client';
// "Lesson 4 of 9 · Back to the lesson": the way back for someone a lesson sent here to try something.
// The shell shows it above any page, so no page has to know about the course.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { cameFromLesson, courseOf, lessonQuery, numberOf } from '@/lib/course';
import { pageHref } from '@/lib/nav';
import { IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import '../course.css';

function Bar() {
  const params = useSearchParams();
  // Taken once: a page that rewrites its address (the stock page's tabs, a filter) shouldn't take the way back with it.
  const [lesson, setLesson] = useState(() => cameFromLesson(params));
  if (!lesson) return null;
  return (
    <nav className="cp-return" aria-label="Back to the course">
      <span>Lesson {numberOf(lesson)} of {courseOf(lesson).lessons.length}</span>
      <Link href={pageHref('course', lessonQuery(lesson.id))}><Icon name="chevron-right" size={18} />Back to the lesson</Link>
      <IconButton icon="close" label="Hide this bar" onClick={() => setLesson(null)} />
    </nav>
  );
}

export function BackToLesson() {
  return <Suspense fallback={null}><Bar /></Suspense>;
}
