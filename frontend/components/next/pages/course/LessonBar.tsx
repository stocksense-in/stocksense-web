'use client';
import Link from 'next/link';
import { useState } from 'react';
import { OUTLINES } from '@/lib/courseOutline';
import { IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { useLessonHref } from './lessonHref';

export function LessonBar({ id }: { id: string }) {
  const [hidden, setHidden] = useState(false);
  const href = useLessonHref();
  const course = OUTLINES.find(c => c.lessons.some(l => l.id === id)), lesson = course?.lessons.find(l => l.id === id);
  if (!course || !lesson || hidden) return null;
  return (
    <nav className="cp-return" aria-label="Back to the course">
      <span>Lesson {course.lessons.indexOf(lesson) + 1} of {course.lessons.length}</span>
      <Link href={href(lesson)}><Icon name="chevron-right" size={18} />Back to the lesson</Link>
      <IconButton icon="close" label="Hide this bar" onClick={() => setHidden(true)} />
    </nav>
  );
}
