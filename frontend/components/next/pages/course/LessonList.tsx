'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AFTER, COURSES, finished, lessonById, lessonQuery, nextLesson, numberOf, START, started, type Course } from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { pageHref } from '@/lib/nav';
import { tradeCount } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useLessonsKept } from '@/lib/offlineStore';
import { useSavingWorks } from '@/lib/browserStorage';
import { Button, ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/Meter';
import { toast } from '../../ui/Toast';

export const lessonHref = (id: string) => pageHref('course', lessonQuery(id));

/** What each course is for, shown until it is begun. */
const PROMISE: Record<Course['id'], string> = {
  start: 'By the end you can open an account, read a company and size what you put into it.',
  after: 'What comes next: results, when to sell, funds, IPOs and scams. Open to anyone, and easier after the first course.',
};

/** The two courses. Nothing is locked; the one to do now comes first, with the page's main action. */
export function LessonList() {
  const first = useCourse(START.id).progress;
  const second = useCourse(AFTER.id).progress;
  const { portfolio } = usePaperPortfolio();
  const saving = useSavingWorks();
  const kept = useLessonsKept();
  const startDone = finished(first, START);
  const afterDone = finished(second, AFTER);
  const order = startDone && !afterDone ? [AFTER, START] : COURSES;

  const use = tradeCount(portfolio) ? { href: pageHref('checkup'), text: 'Check what I own' } : { href: pageHref('paper'), text: 'Make a practice trade' };
  const action = (c: Course) => {
    const p = c === START ? first : second;
    const next = nextLesson(p, c);
    return next ? { href: lessonHref(next.id), text: `${started(p) ? 'Continue: lesson' : 'Start lesson'} ${numberOf(next)}` } : use;
  };
  const main = action(order[0]);

  return (
    <>
      <div className="nx-pagehead">
        <div>
          <h1 tabIndex={-1}>Course</h1>
          <p>Learn to invest, from why to your first trade and after it.</p>
          <p className="cp-terms">Two short courses. Free. No account.</p>
        </div>
      </div>
      <nav className="cp-jump" aria-label="Courses">
        {order.map(c => <a key={c.id} href={`#course-${c.id}`}><strong>{c.title}</strong><small>{c.lessons.length} lessons, {c.minutes} min</small></a>)}
      </nav>
      {saving ? null : <p className="nx-note cp-unsaved" role="status">Your browser isn’t saving progress. The lessons all work, but they will show as not done next time.</p>}

      {order.map((c, i) => <CourseBlock key={c.id} course={c} lead={i === 0} action={action(c)} both={startDone && afterDone} />)}

      {kept ? <p className="nx-note cp-kept">These lessons are kept on this device, so they also open without a connection.</p> : null}
      <div className="cp-bar"><ButtonLink variant="primary" block href={main.href}>{main.text}</ButtonLink></div>
    </>
  );
}

/** One course: where you are in it, and its lessons in groups. Only the lead course draws a main button. */
function CourseBlock({ course, lead, action, both }: { course: Course; lead: boolean; action: { href: string; text: string }; both: boolean }) {
  const { progress, reset } = useCourse(course.id);
  const [asking, setAsking] = useState(false);
  const { lessons, groups } = course;
  const next = nextLesson(progress, course);
  const begun = started(progress);
  const done = progress.done.length;

  return (
    <section className="cp-course" id={`course-${course.id}`} aria-labelledby={`cp-${course.id}`}>
      <div className="cp-course-head">
        <h2 id={`cp-${course.id}`}>{course.title}</h2>
        <p>{lessons.length} lessons, {course.minutes} minutes in all.</p>
      </div>
      <div className="cp-list">
        <Card tone={lead ? 'brass' : 'default'} className="cp-next" aria-label={next ? `Your next lesson in ${course.title}` : `${course.title}: finished`}>
          {next ? (
            <>
              <p className="cp-next-at">Next: lesson {numberOf(next)}, {next.minutes} min</p>
              <h3>{next.title}</h3>
            </>
          ) : (
            <h3>{both && lead ? 'You’ve finished both courses.' : 'You’ve finished this course.'}</h3>
          )}
          <div className="cp-next-more">
            {!next ? <p>Use it while it’s fresh. The lessons stay here to read again.</p>
              : begun ? <><ProgressBar value={done} max={lessons.length} label={`Lessons done in ${course.title}`} /><p>{done} of {lessons.length} done</p></>
              : <p>{PROMISE[course.id]}</p>}
          </div>
          {lead ? <ButtonLink variant="primary" href={action.href} className="cp-do cp-wide">{action.text}</ButtonLink>
            : both ? null : <ButtonLink href={action.href} className="cp-do">{action.text}</ButtonLink>}
        </Card>

        <div className="nx-stack cp-groups">
          {groups.map(g => (
            <section key={g.title} aria-labelledby={`cp-${g.ids[0]}`}>
              <h3 id={`cp-${g.ids[0]}`}>{g.title}</h3>
              <ol className="nx-list" start={numberOf(lessonById(g.ids[0])!)}>
                {g.ids.map(id => {
                  const l = lessonById(id)!;
                  const best = progress.best[id];
                  const state = progress.done.includes(id) ? 'done' : begun && next?.id === id ? 'next' : 'todo';
                  return (
                    <li key={id}>
                      <Link href={lessonHref(id)} className="nx-item" data-state={state}>
                        <span className="cp-mark" aria-hidden="true">{state === 'done' ? <Icon name="check" size={16} /> : numberOf(l)}</span>
                        <span className="cp-name"><span className="nx-sr">Lesson {numberOf(l)}: </span>{l.title}</span>
                        <span className="cp-when">
                          {state === 'done' ? `Done${best === undefined ? '' : `, ${best} of 3`}` : state === 'next' ? `Next, ${l.minutes} min` : `${l.minutes} min`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {begun ? <div><Button variant="quiet" size="sm" onClick={() => setAsking(true)}>Start over<span className="nx-sr">: {course.title}</span></Button></div> : null}
        </div>
      </div>

      <Dialog open={asking} onClose={() => setAsking(false)} title="Clear your progress in this course?"
        foot={<>
          <Button onClick={() => setAsking(false)}>Keep it</Button>
          <Button variant="primary" onClick={() => { reset(); setAsking(false); toast('Course progress cleared'); }}>Clear progress</Button>
        </>}>
        <p>All {lessons.length} lessons in “{course.title}” will show as not done. The other course isn’t touched.</p>
      </Dialog>
    </section>
  );
}
