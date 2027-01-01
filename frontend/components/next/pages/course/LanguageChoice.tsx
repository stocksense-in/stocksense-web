'use client';
import Link from 'next/link';
import { hindiHref, lessonHref } from '@/lib/addresses';
import type { Lesson } from '@/lib/courseLesson';
import { chooseLang } from '@/lib/courseLangStore';
import { pageHref } from '@/lib/nav';
import { Card } from '../../ui/Card';
import { inHindi, useCourseText } from './language';

/** English or Hindi, for a lesson or for the list. Each language has an address of its own, so these are links. */
export function LanguageChoice({ lesson }: { lesson?: Lesson }) {
  const { hindi, checked, t } = useCourseText();
  if (!inHindi(lesson)) return null;
  return (
    <>
      <div className="cp-lang">
        <nav className="nx-seg" aria-label={t('Language of the lessons')}>
          <Link lang="en" hrefLang="en" href={lesson ? lessonHref(lesson.id) : pageHref('course')} aria-current={hindi ? undefined : 'true'} onClick={() => chooseLang('en')}>English</Link>
          <Link lang="hi" hrefLang="hi" href={hindiHref(lesson?.id)} aria-current={hindi ? 'true' : undefined} onClick={() => chooseLang('hi')}>हिन्दी</Link>
        </nav>
        <p className="nx-note">{t('Only the lessons of “Your first trade” are in Hindi. The rest of the site stays in English.')}</p>
      </div>
      {checked ? null : (
        <Card tone="alert" role="note" lang="en" aria-label="Draft" className="cp-draft">
          <p><strong>This Hindi is a draft. Nobody who grew up with the language has checked it.</strong> It is shown only while the site is being built. To read it beside the English: <code>docs/hindi-review.md</code>.</p>
        </Card>
      )}
    </>
  );
}
