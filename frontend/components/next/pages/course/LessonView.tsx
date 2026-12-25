'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { lessonHref } from '@/lib/addresses';
import { AFTER, courseOf, fromLessonQuery, START, numberOf, splitLead, TRY_LABEL, tryOf, type Lesson } from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { pageHref } from '@/lib/nav';
import { useSavingWorks } from '@/lib/browserStorage';
import { Badge } from '../../ui/Badge';
import { ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/Meter';
import { loadLessonBar } from './BackToLesson';
import { ChargesTable } from './ChargesTable';
import { Quiz } from './Quiz';

const href = (l: Lesson) => lessonHref(l.id);

export function LessonView({ lesson }: { lesson: Lesson }) {
  const course = courseOf(lesson);
  const { lessons } = course;
  const { progress, open, result } = useCourse(course.id);
  const saving = useSavingWorks();
  const n = numberOf(lesson);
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
          <Link href={pageHref('course')} className="cp-back"><Icon name="chevron-right" size={18} />All lessons</Link>
          <span className="cp-at">{course === START ? null : `${course.title}, `}{n} of {lessons.length}</span>
        </div>
        <ProgressBar value={n} max={lessons.length} label="Place in the course" />
      </div>

      <nav className="cp-side" aria-label="Lessons">
        <ol>
          {lessons.map((l, i) => {
            const isDone = progress.done.includes(l.id);
            return (
              <li key={l.id}>
                <Link href={href(l)} aria-current={l.id === lesson.id ? 'page' : undefined}>
                  <span className="cp-side-n">{isDone ? <Icon name="check" size={16} /> : i + 1}</span>
                  <span>{l.title}{isDone ? <span className="nx-sr">, done</span> : null}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <article className="nx-stack cp-article">
        <header>
          <h1 tabIndex={-1}>{lesson.title}</h1>
          <p className="nx-row cp-meta">{lesson.minutes} min{done ? <Badge icon="check">Done, {progress.best[lesson.id] ?? 3} of 3</Badge> : null}</p>
          {saving ? null : <p className="nx-note">Your browser isn’t saving progress.</p>}
        </header>

        <Card tone="brass" as="div">
          <h2 className="cp-short">In short</h2>
          <p className="cp-takeaway">{lesson.takeaway}</p>
        </Card>

        <div className="cp-body">
          {lesson.body.map(text => {
            const [lead, rest] = splitLead(text);
            return <p key={text}>{lead ? <strong>{lead}</strong> : null}{rest}</p>;
          })}
        </div>
        {lesson.charges ? <ChargesTable /> : null}

        <Card as="section" aria-labelledby="cp-try" className="cp-try">
          <div>
            <h2 id="cp-try">Try it</h2>
            <p>{task.label}.</p>
          </div>
          <ButtonLink href={pageHref(task.page, fromLessonQuery(lesson.id, task.query))} iconEnd="arrow-right">{TRY_LABEL[task.page] ?? 'Open it'}</ButtonLink>
        </Card>

        {lesson.id === 'buying' ? (
          <p className="cp-links">Never seen a broker’s order screen? <Link className="cp-link" href={pageHref('order', fromLessonQuery(lesson.id))}>Rehearse a real order</Link> first.</p>
        ) : null}
        {lesson.id === 'sips' || lesson.id === 'regular-direct' ? (
          <p className="cp-links">{lesson.id === 'sips' ? 'Never started one?' : 'Would you spot it in a list?'} <Link className="cp-link" href={pageHref('sip', fromLessonQuery(lesson.id))}>Rehearse your first SIP</Link>, from KYC to selling.</p>
        ) : null}
        {lesson.id === 'mistakes' ? (
          <p className="cp-links">Would you sell in a fall? <Link className="cp-link" href={pageHref('crash', fromLessonQuery(lesson.id))}>Live through a real one</Link>, one decision at a time.</p>
        ) : null}
        {lesson.id === 'mistakes' ? (
          <p className="cp-links">Could you have seen a company’s trouble coming? <Link className="cp-link" href={pageHref('spot', fromLessonQuery(lesson.id))}>Read some real ones</Link> before you’re told who they were.</p>
        ) : null}
        {lesson.id === 'reading' ? (
          <p className="cp-links">Want practice first? <Link className="cp-link" href={pageHref('spot', fromLessonQuery(lesson.id))}>Read a real company’s past figures</Link>, then see what happened to it.</p>
        ) : null}
        {lesson.id === 'tips' ? (
          <p className="cp-links">Got a tip right now? <Link className="cp-link" href={pageHref('tip', fromLessonQuery(lesson.id))}>Check it step by step</Link>.</p>
        ) : null}

        <Quiz lesson={lesson} progress={progress} onResult={c => result(lesson.id, c)} />

        {lesson.links ? (
          <p className="cp-links">Read more: {lesson.links.map((l, i) => (
            <span key={l.page}>{i ? ', ' : ''}<Link className="cp-link" href={pageHref(l.page, fromLessonQuery(lesson.id, l.query))}>{l.label}</Link></span>
          ))}</p>
        ) : null}

        <nav className="cp-ends" aria-label="Other lessons">
          {prev ? <Link href={href(prev)}><small>Lesson {n - 1}</small>{prev.title}</Link> : <span />}
          {next ? <Link href={href(next)}><small>Lesson {n + 1}</small>{next.title}</Link> 
            : course === START ? <Link href={href(AFTER.lessons[0])}><small>Next course: {AFTER.title}</small>{AFTER.lessons[0].title}</Link>
            : <Link href={pageHref('course')}><small>The end</small>All lessons</Link>}
        </nav>
      </article>
    </div>
  );
}
