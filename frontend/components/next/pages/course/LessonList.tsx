'use client';
import Link from 'next/link';
import { useState } from 'react';
import { finished, GROUPS, LESSONS, lessonById, lessonQuery, nextLesson, numberOf, started, totalMinutes } from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { pageHref } from '@/lib/nav';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useSavingWorks } from '@/lib/browserStorage';
import { Button, ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { ProgressBar } from '../../ui/Meter';
import { toast } from '../../ui/Toast';

export const lessonHref = (id: string) => pageHref('course', lessonQuery(id));

export function LessonList() {
  const { progress, reset } = useCourse();
  const { portfolio } = usePaperPortfolio();
  const saving = useSavingWorks();
  const [asking, setAsking] = useState(false);
  const next = nextLesson(progress);
  const begun = started(progress);
  const done = progress.done.length;
  const n = next ? numberOf(next) : 0;

  // One main action, drawn in the card on wide screens and in a bar above the tabs on phones.
  const main = next
    ? { href: lessonHref(next.id), text: `${begun ? 'Continue: lesson' : 'Start lesson'} ${n}` }
    : portfolio?.trades.length
      ? { href: pageHref('checkup'), text: 'Check what I own' }
      : { href: pageHref('paper'), text: 'Make a practice trade' };

  return (
    <>
      <div className="nx-pagehead">
        <div>
          <h1 tabIndex={-1}>Course</h1>
          <p>Learn to invest, from why to your first trade.</p>
          <p className="cp-terms">Nine lessons, {totalMinutes} minutes in all. Free. No account.</p>
        </div>
      </div>
      {saving ? null : <p className="nx-note cp-unsaved" role="status">Your browser isn’t saving progress. The lessons all work, but they will show as not done next time.</p>}

      <div className="cp-list">
        <Card tone="brass" className="cp-next" aria-label={next ? 'Your next lesson' : 'Course finished'}>
          {next ? (
            <>
              <p className="cp-next-at">Next: lesson {n}, {next.minutes} min</p>
              <h2>{next.title}</h2>
            </>
          ) : (
            <h2>You’ve finished the course.</h2>
          )}
          <div className="cp-next-more">
            {finished(progress) ? <p>Use it while it’s fresh. The lessons stay here to read again.</p>
              : begun ? <><ProgressBar value={done} max={LESSONS.length} label="Lessons done" /><p>{done} of {LESSONS.length} done</p></>
              : <p>By the end you can open an account, read a company and size what you put into it.</p>}
          </div>
          <ButtonLink variant="primary" href={main.href} className="cp-wide">{main.text}</ButtonLink>
        </Card>

        <div className="nx-stack cp-groups">
          {GROUPS.map(g => (
            <section key={g.title} aria-labelledby={`cp-${g.ids[0]}`}>
              <h2 id={`cp-${g.ids[0]}`}>{g.title}</h2>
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
          {begun ? <div><Button variant="quiet" size="sm" onClick={() => setAsking(true)}>Start over</Button></div> : null}
        </div>
      </div>

      <div className="cp-bar"><ButtonLink variant="primary" block href={main.href}>{main.text}</ButtonLink></div>

      <Dialog open={asking} onClose={() => setAsking(false)} title="Clear your course progress?"
        foot={<>
          <Button onClick={() => setAsking(false)}>Keep it</Button>
          <Button variant="primary" onClick={() => { reset(); setAsking(false); toast('Course progress cleared'); }}>Clear progress</Button>
        </>}>
        <p>All nine lessons will show as not done.</p>
      </Dialog>
    </>
  );
}
