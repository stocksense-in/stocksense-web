// The first course in Hindi. A draft until NEXT_PUBLIC_HINDI=checked: not found in public builds. See lib/courseLang.ts.
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { CourseLanguage } from '@/components/next/pages/course/language';
import { hindiOn } from '@/lib/courseLang';
import { hindiMeta, hindiPage } from './hindi';

export const generateMetadata = () => (hindiOn() ? hindiMeta() : {});

export default function HindiCourseRoute() {
  if (!hindiOn()) notFound();
  return <CourseLanguage text={hindiPage()}><StockSensePage initialPage="course" /></CourseLanguage>;
}
