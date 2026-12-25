import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { COURSES, courseOf, lessonById, numberOf } from '@/lib/course';
import { KEEP } from '@/lib/server';

export const alt = 'The lesson’s title and what it says in short';
export const size = SIZE;
export const contentType = 'image/png';
export const generateStaticParams = () => COURSES.flatMap(c => c.lessons).map(l => ({ lesson: l.id }));

export default async function Image({ params }: { params: Promise<{ lesson: string }> }) {
  const l = lessonById((await params).lesson);
  if (!l) notFound();
  return picture({ over: `${courseOf(l).title}: lesson ${numberOf(l)}, ${l.minutes} minutes, free`, title: l.title, line: l.takeaway, keep: KEEP });
}
