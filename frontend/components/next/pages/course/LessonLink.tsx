import Link from 'next/link';
import { lessonById, lessonQuery } from '@/lib/course';
import { pageHref } from '@/lib/nav';

/** One line on another page that points to the lesson behind it: "Thinking of applying? IPOs: how they work, 5 min." */
export function LessonLink({ id, ask }: { id: string; ask: string }) {
  const lesson = lessonById(id);
  if (!lesson) return null;
  return <p className="nx-note">{ask} <Link href={pageHref('course', lessonQuery(id))} className="nx-text-link">{lesson.title}</Link>, a {lesson.minutes}-minute lesson.</p>;
}
