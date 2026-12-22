import Link from 'next/link';
import { LESSON_NAMES, type LinkedLesson } from '@/lib/lessonNames';
import { pageHref } from '@/lib/nav';

/** One line on another page that points to the lesson behind it: "Thinking of applying? IPOs: how they work, 5 min." */
export function LessonLink({ id, ask }: { id: LinkedLesson; ask: string }) {
  const { title, minutes } = LESSON_NAMES[id];
  return <p className="nx-note">{ask} <Link href={pageHref('course', `?lesson=${id}`)} className="nx-text-link">{title}</Link>, a {minutes}-minute lesson.</p>;
}
