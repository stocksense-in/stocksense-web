'use client';
import Link from 'next/link';
import { useState } from 'react';
import { courseOf, lessonById, numberOf } from '@/lib/course';
import { IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { useLessonHref } from './language';

export function LessonBar({ id }: { id: string }) {
  const [hidden, setHidden] = useState(false);
  const href = useLessonHref();
  const lesson = lessonById(id);
  if (!lesson || hidden) return null;
  return (
    <nav className="cp-return" aria-label="Back to the course">
      <span>Lesson {numberOf(lesson)} of {courseOf(lesson).lessons.length}</span>
      <Link href={href(lesson)}><Icon name="chevron-right" size={18} />Back to the lesson</Link>
      <IconButton icon="close" label="Hide this bar" onClick={() => setHidden(true)} />
    </nav>
  );
}
