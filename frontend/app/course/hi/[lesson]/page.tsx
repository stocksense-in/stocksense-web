// A lesson in Hindi, drawn when the site is built. Not found in public builds until NEXT_PUBLIC_HINDI=checked.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { GivenLesson } from '@/components/next/pages/course/given';
import { CourseLanguage } from '@/components/next/pages/course/language';
import { hindiHref } from '@/lib/addresses';
import { LESSONS } from '@/lib/course';
import { hindiOn } from '@/lib/courseLang';
import { trail } from '@/lib/seo';
import { hindiMeta, hindiPage } from '../hindi';

export const generateStaticParams = () => (hindiOn() ? LESSONS.map(l => ({ lesson: l.id })) : []);

type Props = { params: Promise<{ lesson: string }> };

async function named(params: Props['params']) {
  const { lesson } = await params;
  return (hindiOn() ? LESSONS.find(l => l.id === lesson) : undefined) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return hindiMeta(await named(params));
}

export default async function HindiLessonRoute({ params }: Props) {
  const l = await named(params), text = hindiPage(l);
  return (
    <CourseLanguage text={text}>
      <GivenLesson lesson={l}>
        <StockSensePage initialPage="course">
          <JsonLd data={trail([{ name: text.words.Course, path: hindiHref() }, { name: text.titles[l.id], path: hindiHref(l.id) }])} />
        </StockSensePage>
      </GivenLesson>
    </CourseLanguage>
  );
}
