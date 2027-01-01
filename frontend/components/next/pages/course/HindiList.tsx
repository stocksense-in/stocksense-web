'use client';
import { lessonHref } from '@/lib/addresses';
import { useSavingWorks } from '@/lib/browserStorage';
import { AFTER_LIST as AFTER, placeOf, START_LIST as START } from '@/lib/courseLesson';
import { finished, nextLesson, started } from '@/lib/courseOutline';
import { useCourse } from '@/lib/courseStore';
import { pageHref } from '@/lib/nav';
import { useLessonsKept } from '@/lib/offlineStore';
import { stepHref, usePath } from '../../path/usePath';
import { ButtonLink } from '../../ui/Button';
import { LanguageChoice } from './LanguageChoice';
import { CourseBlock } from './LessonList';
import { useCourseText } from './language';

/** The Hindi list: the first course, and the way to the second one, which is only in English. */
export function HindiList() {
  const { t, href } = useCourseText();
  const { progress } = useCourse(START.id);
  const second = useCourse(AFTER.id).progress;
  const { now: step } = usePath();
  const saving = useSavingWorks();
  const kept = useLessonsKept();
  const next = nextLesson(progress, START);
  const after = lessonHref((nextLesson(second, AFTER) ?? AFTER.lessons[0]).id);
  const action = next
    ? { href: href(next), text: started(progress) ? t('Continue: lesson {n}', { n: placeOf(next.id) }) : t('Start lesson {n}', { n: placeOf(next.id) }) }
    : { href: step ? stepHref(step) : pageHref('dashboard'), text: t('See what to do next') };
  return (
    <>
      <div className="nx-pagehead">
        <div>
          <h1 tabIndex={-1}>{t('Course')}</h1>
          <p>{t('Learn to invest, from why to your first trade.')}</p>
        </div>
      </div>
      <LanguageChoice />
      {saving ? null : <p className="nx-note cp-unsaved" role="status">{t('Your browser isn’t saving progress. The lessons all work, but they will show as not done next time.')}</p>}
      <CourseBlock course={START} lead action={action} both={finished(progress) && finished(second, AFTER)} />
      <section className="cp-other cp-then" aria-labelledby="cp-then">
        <h2 id="cp-then">{t('Then: the second course')}</h2>
        <p lang="en">{AFTER.title}</p>
        <p>{t('Results, when to sell, funds, IPOs and scams. It is only in English so far.')}</p>
        <ButtonLink href={after}>{t('Open it in English')}</ButtonLink>
      </section>
      {kept ? <p className="nx-note cp-kept">{t('These lessons are kept on this device, so they also open without a connection.')}</p> : null}
      <div className="cp-bar"><ButtonLink variant="primary" block href={action.href}>{action.text}</ButtonLink></div>
    </>
  );
}
