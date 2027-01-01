// A lesson at an address of its own. Its whole text is in the site already, so every lesson is drawn when the site is built.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { GivenLesson } from '@/components/next/pages/course/language';
import { lessonHref } from '@/lib/addresses';
import { COURSES, courseOf, lessonById, numberOf, type Lesson } from '@/lib/course';
import { PATHS } from '@/lib/nav';
import { ownMeta, trail } from '@/lib/seo';
import { languages } from '../languages';

export const generateStaticParams = () => COURSES.flatMap(c => c.lessons).map(l => ({ lesson: l.id }));

type Props = { params: Promise<{ lesson: string }> };

async function named(params: Props['params']): Promise<Lesson> {
  return lessonById((await params).lesson) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await named(params);
  const meta = ownMeta({ path: lessonHref(l.id), title: l.title, description: `${l.takeaway} Lesson ${numberOf(l)} of “${courseOf(l).title}”, a free course: ${l.minutes} minutes and three questions.` });
  return { ...meta, alternates: { ...meta.alternates, ...languages(l) } };
}

export default async function LessonRoute({ params }: Props) {
  const l = await named(params);
  return (
    <GivenLesson lesson={l}>
      <StockSensePage initialPage="course">
        <JsonLd data={trail([{ name: 'Course', path: PATHS.course }, { name: l.title, path: lessonHref(l.id) }])} />
      </StockSensePage>
    </GivenLesson>
  );
}
