'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { metricHref } from '@/lib/addresses';
import { AFTER_LIST as AFTER, fromLessonQuery, listOf, placeOf, splitLead, START_LIST as START, TRY_LABEL, tryOf, type Lesson } from '@/lib/courseLesson';
import { useCourse } from '@/lib/courseStore';
import { METRIC_KEYS, METRIC_NAMES } from '@/lib/metricNames';
import { pageHref } from '@/lib/nav';
import { useSavingWorks } from '@/lib/browserStorage';
import { Badge } from '../../ui/Badge';
import { ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/Meter';
import { loadLessonBar } from './BackToLesson';
import { ChargesTable } from './ChargesTable';
import { LanguageChoice } from './LanguageChoice';
import { useCourseText } from './language';
import { laterPanel } from '../../ui/later';
import { Quiz } from './Quiz';

/** Only the lesson on taxes has it, so the others don't fetch it. Without a connection it may be missing: then it says so, and the lesson stays. */
const BudgetDay = laterPanel('the Budget', () => import('./BudgetDay').then(m => m.BudgetDay), true, <></>);

/** What these ask for can only be done with a share in Practice, and a first reader has none. */
const NEEDS_SHARES = ['mistakes', 'taxes', 'selling'];

export function LessonView({ lesson }: { lesson: Lesson }) {
  const { hindi, t, text, title, href, list } = useCourseText();
  const says = text(lesson);
  const course = listOf(lesson.id);
  const { lessons } = course;
  const { progress, open, result } = useCourse(course.id);
  const saving = useSavingWorks();
  const n = placeOf(lesson.id);
  const task = tryOf(lesson);
  const done = progress.done.includes(lesson.id);
  const [prev, next] = [lessons[n - 2], lessons[n]];

  // Remembered as the lesson to continue with.
  useEffect(() => { open(lesson.id); }, [open, lesson.id]);
  // The bar that leads back here from “Try it”. Fetched now, so that it is there if the connection goes in between.
  useEffect(() => {
    const t = setTimeout(() => { loadLessonBar().catch(() => {}); }, 2500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="cp-lesson">
      <div className="cp-top">
        <div className="nx-row nx-row-between">
          <Link href={list} className="cp-back"><Icon name="chevron-right" size={18} />{t('All lessons')}</Link>
          <span className="cp-at">{course === START ? null : `${course.title}, `}{t('{n} of {total}', { n, total: lessons.length })}</span>
        </div>
        <ProgressBar value={n} max={lessons.length} label={t('Place in the course')} />
        <LanguageChoice lesson={lesson} />
      </div>

      <nav className="cp-side" aria-label={t('Lessons')}>
        <ol>
          {lessons.map((l, i) => {
            const isDone = progress.done.includes(l.id);
            return (
              <li key={l.id}>
                <Link href={href(l)} aria-current={l.id === lesson.id ? 'page' : undefined}>
                  <span className="cp-side-n">{isDone ? <Icon name="check" size={16} /> : i + 1}</span>
                  <span>{title(l)}{isDone ? <span className="nx-sr">{t(', done')}</span> : null}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <article className="nx-stack cp-article">
        <header>
          <h1 tabIndex={-1}>{says.title}</h1>
          <p className="nx-row cp-meta">{t('{m} min', { m: lesson.minutes })}{done ? <Badge icon="check">{t('Done, {n} of 3', { n: progress.best[lesson.id] ?? 3 })}</Badge> : null}</p>
          {saving ? null : <p className="nx-note">{t('Your browser isn’t saving progress.')}</p>}
        </header>

        <Card tone="brass" as="div">
          <h2 className="cp-short">{t('In short')}</h2>
          <p className="cp-takeaway">{says.takeaway}</p>
        </Card>

        <div className="cp-body">
          {says.body.map((para, i) => {
            const [lead, rest] = splitLead(para);
            return <p key={para} id={`part-${i + 1}`} tabIndex={-1}>{lead ? <strong>{lead}</strong> : null}{rest}</p>;
          })}
        </div>
        {says.charges ? <ChargesTable lines={says.charges} /> : null}
        {lesson.id === 'taxes' && !hindi ? <BudgetDay /> : null}

        <Quiz lesson={lesson} progress={progress} onResult={c => result(lesson.id, c)} />

        <Card as="section" aria-labelledby="cp-try" className="cp-try">
          <div>
            <h2 id="cp-try">{t('Try it')}</h2>
            <p>{t('{line}.', { line: says.tryIt })}</p>
            {NEEDS_SHARES.includes(lesson.id) ? <p>{t('Nothing in Practice yet? Buy one share there first. It’s virtual money, and it takes about a minute.')}</p> : null}
          </div>
          <ButtonLink href={pageHref(task.page, fromLessonQuery(lesson.id, task.query))} iconEnd="arrow-right">{t(TRY_LABEL[task.page] ?? 'Open it')}</ButtonLink>
        </Card>

        {lesson.id === 'buying' ? (
          <p className="cp-links">{t('Never seen a broker’s order screen?')} <Link className="cp-link" href={pageHref('order', fromLessonQuery(lesson.id))}>{t('Rehearse a real order')}</Link>{t(' first.')}</p>
        ) : null}
        {lesson.id === 'sips' || lesson.id === 'regular-direct' ? (
          <p className="cp-links">{lesson.id === 'sips' ? t('Never started one?') : 'No fund yet? See whether you’d pick the right one from a list.'} <Link className="cp-link" href={pageHref('sip', fromLessonQuery(lesson.id))}>{t('Rehearse your first SIP')}</Link>{t(', from KYC to selling.')}</p>
        ) : null}
        {lesson.id === 'mistakes' ? (
          <p className="cp-links">{t('Would you sell in a fall?')} <Link className="cp-link" href={pageHref('crash', fromLessonQuery(lesson.id))}>{t('Live through a real one')}</Link>{t(', one decision at a time.')}</p>
        ) : null}
        {lesson.id === 'mistakes' ? (
          <p className="cp-links">{t('Could you have seen a company’s trouble coming?')} <Link className="cp-link" href={pageHref('spot', fromLessonQuery(lesson.id))}>{t('Read some real ones')}</Link>{t(' before you’re told who they were.')}</p>
        ) : null}
        {lesson.id === 'reading' ? (
          <p className="cp-links">{t('Want practice first?')} <Link className="cp-link" href={pageHref('spot', fromLessonQuery(lesson.id))}>{t('Read a real company’s past figures')}</Link>{t(', then see what happened to it.')}</p>
        ) : null}
        {lesson.id === 'reading' && !hindi ? (
          <p className="cp-links">Each number with a worked sum, and what is usual: {METRIC_KEYS.map((k, i) => (
            <span key={k}>{i ? ', ' : ''}<Link className="cp-link" href={metricHref(k) + fromLessonQuery(lesson.id)}>{METRIC_NAMES[k]}</Link></span>
          ))}.</p>
        ) : null}
        {lesson.id === 'results' && !hindi ? (
          <p className="cp-links">Is 9% a good margin? <Link className="cp-link" href={metricHref('margin') + fromLessonQuery(lesson.id)}>See what other companies keep</Link>, by kind of business.</p>
        ) : null}
        {lesson.id === 'tips' ? (
          <p className="cp-links">Got a tip right now? <Link className="cp-link" href={pageHref('tip', fromLessonQuery(lesson.id))}>Check it step by step</Link>.</p>
        ) : null}

        {lesson.links ? (
          <p className="cp-links">{t('Read more: ')}{lesson.links.map((l, i) => (
            <span key={l.page}>{i ? ', ' : ''}<Link className="cp-link" href={pageHref(l.page, fromLessonQuery(lesson.id, l.query))}>{says.links[i]}</Link></span>
          ))}</p>
        ) : null}

        <nav className="cp-ends" aria-label={t('Other lessons')}>
          {prev ? <Link href={href(prev)}><small>{t('Lesson {n}', { n: n - 1 })}</small>{title(prev)}</Link> : <span />}
          {next ? <Link href={href(next)}><small>{t('Lesson {n}', { n: n + 1 })}</small>{title(next)}</Link> 
            : course === START ? <Link href={href(AFTER.lessons[0])}><small>{t('Next course: {course}', { course: AFTER.title })}</small><span lang={hindi ? 'en' : undefined}>{AFTER.lessons[0].title}</span></Link>
            : <Link href={pageHref('course')}><small>The end</small>All lessons</Link>}
        </nav>
      </article>
    </div>
  );
}
