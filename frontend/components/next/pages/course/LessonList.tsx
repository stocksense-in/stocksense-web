'use client';
import Link from 'next/link';
import { useState } from 'react';
import { lessonHref } from '@/lib/addresses';
import { AFTER_LIST as AFTER, LISTS, placeOf, START_LIST as START, type CourseList } from '@/lib/courseLesson';
import { finished, nextLesson, started } from '@/lib/courseOutline';
import { useCourse } from '@/lib/courseStore';
import { pageHref } from '@/lib/nav';
import { useLessonsKept } from '@/lib/offlineStore';
import { useSavingWorks } from '@/lib/browserStorage';
import { stepHref, usePath } from '../../path/usePath';
import { Button, ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/Meter';
import { toast } from '../../ui/Toast';
import { LanguageChoice } from './LanguageChoice';
import { RecallCard } from './RecallCard';
import { useCourseText } from './language';

/** What each course is for, shown until it is begun. */
const PROMISE: Record<CourseList['id'], string> = {
  start: 'By the end you can open an account, read a company and size what you put into it.',
  after: 'What comes next: results, when to sell, funds, IPOs and scams. Open to anyone, and easier after the first course.',
};

/** The two courses. Nothing is locked: the one to do now is open, and the other is folded under it. */
export function LessonList() {
  const first = useCourse(START.id).progress;
  const second = useCourse(AFTER.id).progress;
  const { now: step, owner } = usePath();
  const saving = useSavingWorks();
  const kept = useLessonsKept();
  const startDone = finished(first, START);
  const afterDone = finished(second, AFTER);
  // The second course follows a first buy, which an owner has behind them. Until it has been practised, the next step on the path comes before it.
  const order = startDone && !afterDone && (!step || owner || step.id === 'shortlist' || step.id === 'follow' || started(second)) ? [AFTER, START] : LISTS;

  const use = step ? { href: stepHref(step), text: step.action } : { href: pageHref('checkup'), text: 'Check what I own' };
  const action = (c: CourseList) => {
    const p = c === START ? first : second;
    const next = nextLesson(p, c);
    return next ? { href: lessonHref(next.id), text: `${started(p) ? 'Continue: lesson' : 'Start lesson'} ${placeOf(next.id)}` } : use;
  };
  const main = action(order[0]);

  return (
    <>
      <div className="nx-pagehead">
        <div>
          <h1 tabIndex={-1}>Course</h1>
          <p>Learn to invest, from why to your first trade and after it.</p>
        </div>
      </div>
      <LanguageChoice />
      {saving ? null : <p className="nx-note cp-unsaved" role="status">Your browser isn’t saving progress. The lessons all work, but they will show as not done next time.</p>}

      <CourseBlock course={order[0]} lead action={main} both={startDone && afterDone} />
      <RecallCard />
      <div className="cp-other">
        <Disclosure summary={`${order[1] === AFTER ? 'For later' : 'Done'}: ${order[1].title}, ${order[1].lessons.length} lessons`}>
          <CourseBlock course={order[1]} lead={false} action={action(order[1])} both={startDone && afterDone} />
        </Disclosure>
      </div>

      {kept ? <p className="nx-note cp-kept">These lessons are kept on this device, so they also open without a connection.</p> : null}
      <div className="cp-bar"><ButtonLink variant="primary" block href={main.href}>{main.text}</ButtonLink></div>
    </>
  );
}

/** One course: where you are in it, and its lessons in groups. Only the lead course draws a main button. */
export function CourseBlock({ course, lead, action, both }: { course: CourseList; lead: boolean; action: { href: string; text: string }; both: boolean }) {
  const { progress, reset } = useCourse(course.id);
  const [asking, setAsking] = useState(false);
  const { hindi, t, title, href } = useCourseText();
  const name = t(course.title);
  const { lessons, groups } = course;
  const next = nextLesson(progress, course);
  const begun = started(progress);
  const done = progress.done.length;

  return (
    <section className="cp-course" id={`course-${course.id}`} aria-labelledby={`cp-${course.id}`}>
      <div className="cp-course-head">
        <h2 id={`cp-${course.id}`}>{name}</h2>
        <p>{t('{n} lessons, {m} minutes in all.', { n: lessons.length, m: course.minutes })}</p>
      </div>
      <div className="cp-list">
        <Card tone={lead ? 'brass' : 'default'} className="cp-next" aria-label={next ? t('Your next lesson in {course}', { course: name }) : t('{course}: finished', { course: name })}>
          {next ? (
            <>
              <p className="cp-next-at">{t('Next: lesson {n}, {m} min', { n: placeOf(next.id), m: next.minutes })}</p>
              <h3>{title(next)}</h3>
            </>
          ) : (
            <h3>{both && lead ? t('You’ve finished both courses.') : t('You’ve finished this course.')}</h3>
          )}
          <div className="cp-next-more">
            {!next ? <p>{t('Use it while it’s fresh. The lessons stay here to read again.')}</p>
              : begun ? <><ProgressBar value={done} max={lessons.length} label={t('Lessons done in {course}', { course: name })} /><p>{t('{n} of {total} done', { n: done, total: lessons.length })}</p></>
              : <p>{t(PROMISE[course.id])}</p>}
          </div>
          {lead ? <ButtonLink variant="primary" href={action.href} className="cp-do cp-wide">{action.text}</ButtonLink>
            : both ? null : <ButtonLink href={action.href} className="cp-do">{action.text}<span className="nx-sr">: {course.title}</span></ButtonLink>}
        </Card>

        <div className="nx-stack cp-groups">
          {groups.map(g => (
            <section key={g.title} aria-labelledby={`cp-${g.ids[0]}`}>
              <h3 id={`cp-${g.ids[0]}`}>{t(g.title)}</h3>
              <ol className="nx-list" start={placeOf(g.ids[0])}>
                {g.ids.map(id => {
                  const l = lessons.find(x => x.id === id)!;
                  const best = progress.best[id];
                  const state = progress.done.includes(id) ? 'done' : begun && next?.id === id ? 'next' : 'todo';
                  return (
                    <li key={id}>
                      <Link href={href(l)} className="nx-item" data-state={state}>
                        <span className="cp-mark" aria-hidden="true">{state === 'done' ? <Icon name="check" size={16} /> : placeOf(id)}</span>
                        <span className="cp-name"><span className="nx-sr">{t('Lesson {n}: ', { n: placeOf(id) })}</span>{title(l)}</span>
                        <span className="cp-when">
                          {state === 'done' ? (best === undefined ? t('Done') : t('Done, {n} of 3', { n: best })) : state === 'next' ? t('Next, {m} min', { m: l.minutes }) : t('{m} min', { m: l.minutes })}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {begun ? <div><Button variant="quiet" size="sm" onClick={() => setAsking(true)}>{t('Start over')}<span className="nx-sr">: {name}</span></Button></div> : null}
        </div>
      </div>

      <Dialog open={asking} onClose={() => setAsking(false)} title={t('Clear your progress in this course?')}
        foot={<>
          <Button onClick={() => setAsking(false)}>{t('Keep it')}</Button>
          <Button variant="primary" onClick={() => { reset(); setAsking(false); toast(t('Course progress cleared'), undefined, hindi ? 'hi' : undefined); }}>{t('Clear progress')}</Button>
        </>}>
        <p>{t('All {n} lessons in “{course}” will show as not done. The other course isn’t touched.', { n: lessons.length, course: name })}</p>
      </Dialog>
    </section>
  );
}
