'use client';
// Looking back at finished lessons (/course/recall): one question at a time, each with its reason and the part of the lesson
// that explains it. Which lessons and when: lib/recall.ts. The questions: lib/recallQuestions.ts.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { lessonPartHref } from '@/lib/addresses';
import type { Lesson } from '@/lib/courseLesson';
import { pageHref } from '@/lib/nav';
import { pick, type Recall } from '@/lib/recall';
import type { RecallQuestion } from '@/lib/recallQuestions';
import { saveAnswer, useRecall } from '@/lib/recallStore';
import { stepHref, usePath } from '../../path/usePath';
import { Button, ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { Options } from './Quiz';
import '../recall.css';

/** The questions, and the lessons they come from. Neither is part of the course's pages: CoursePage fetches them once a lesson is finished. */
export const loadBank = async () => {
  const [{ RECALL, partOf }, { lessonById }] = await Promise.all([import('@/lib/recallQuestions'), import('@/lib/course')]);
  return { RECALL, partOf, lessonById };
};
type Bank = Awaited<ReturnType<typeof loadBank>>;

interface Ask { lesson: Lesson; q: RecallQuestion; /** The part of the lesson that explains it. */ href: string }

const asksFor = ({ RECALL, partOf, lessonById }: Bank, saved: Recall, lessons: string[]): Ask[] => lessons.flatMap(id => {
  const lesson = lessonById(id), mine = RECALL[id] ?? [];
  const q = mine.find(x => x.id === pick(saved.lessons[id], mine.map(m => m.id)));
  return lesson && q ? [{ lesson, q, href: lessonPartHref(id, partOf(lesson, q)) }] : [];
});

export function RecallView() {
  const recall = useRecall();
  const [bank, setBank] = useState<Bank | null>();
  useEffect(() => { if (bank === undefined) loadBank().then(setBank, () => setBank(null)); }, [bank]);
  return (
    <div className="rc">
      <Link href={pageHref('course')} className="cp-back"><Icon name="chevron-right" size={18} />All lessons</Link>
      <h1 tabIndex={-1}>A quick look back</h1>
      {bank === null ? <ErrorState title="The questions didn’t load" onRetry={() => setBank(undefined)}>What you have finished is safe in this browser.</ErrorState>
        : recall && bank ? <Round bank={bank} saved={recall.saved} lessons={recall.lessons} />
        : <Card as="div"><SkeletonRows rows={4} what="the questions" /></Card>}
    </div>
  );
}

/** The questions are drawn once, when it opens: an answer is saved at once and changes what is due. */
function Round({ bank, saved, lessons }: { bank: Bank; saved: Recall; lessons: string[] }) {
  const [asks] = useState(() => asksFor(bank, saved, lessons));
  const [at, setAt] = useState(0);
  const [missed, setMissed] = useState<Ask[]>([]);
  if (!asks.length) return <Nothing />;
  if (at >= asks.length) return <Finished missed={missed} />;
  return (
    <Question key={asks[at].q.id} ask={asks[at]} at={at + 1} of={asks.length}
      onAnswer={right => { saveAnswer(asks[at].lesson.id, asks[at].q.id, right); if (!right) setMissed(m => [...m, asks[at]]); }}
      onNext={() => setAt(at + 1)} />
  );
}

function Question({ ask: { lesson, q, href }, at, of, onAnswer, onNext }: { ask: Ask; at: number; of: number; onAnswer: (right: boolean) => void; onNext: () => void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [gap, setGap] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const right = chosen !== null && !!q.options[chosen].correct;

  const toAnswers = () => form.current?.querySelector('input')?.focus();
  // The first question leaves the page's title in focus; each later one takes over from the button that is gone.
  useEffect(() => { if (at > 1) toAnswers(); }, [at]);
  useEffect(() => { if (checked) result.current?.focus(); }, [checked]);

  const show = (choice: number | null) => {
    setChosen(choice);
    setGap(false);
    setChecked(true);
    onAnswer(choice !== null && !!q.options[choice].correct);
  };
  const check = () => {
    if (checked) return;
    if (chosen === null) { setGap(true); toAnswers(); } else show(chosen);
  };

  return (
    <Card as="div" className="cp-quiz rc-ask">
      <form ref={form} onSubmit={e => { e.preventDefault(); check(); }}>
        <p className="rc-at">Question {at} of {of}</p>
        <fieldset aria-describedby={gap ? 'rc-gap' : undefined}>
          <legend>{q.q}</legend>
          <Options name="rc-q" options={q.options} chosen={chosen} checked={checked} onChoose={i => { setChosen(i); setGap(false); }} />
          {gap ? <p className="nx-error" id="rc-gap" role="alert"><Icon name="alert" size={16} />Pick an answer first, or press “Not sure”.</p> : null}
        </fieldset>
        {checked ? (
          <div className="rc-result" ref={result} tabIndex={-1}>
            <p><strong>{right ? 'Right.' : chosen === null ? 'Here is the answer.' : 'Not quite.'}</strong> {q.why}</p>
            <p className="rc-from">Read it again: <Link className="cp-link" href={href}>{lesson.title}</Link></p>
            {right ? null : <p className="nx-note">This question comes back in a few days.</p>}
            <Button variant="primary" onClick={onNext}>{at < of ? 'Next question' : 'Finish'}</Button>
          </div>
        ) : (
          <div className="rc-do">
            <Button variant="primary" type="submit">Check my answer</Button>
            <Button variant="quiet" onClick={() => show(null)}>Not sure, show me</Button>
          </div>
        )}
      </form>
    </Card>
  );
}

function Finished({ missed }: { missed: Ask[] }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  return (
    <Card as="div" className="rc-end">
      <h2 ref={title} tabIndex={-1}>That’s all for now</h2>
      {missed.length ? (
        <>
          <p>If you have a few minutes, {missed.length === 1 ? 'this part is' : 'these parts are'} worth reading again:</p>
          <ul className="rc-parts">{missed.map(({ lesson, q, href }) => <li key={q.id}><Link className="cp-link" href={href}>{lesson.title}</Link></li>)}</ul>
        </>
      ) : <p>They come back after longer and longer gaps, and then stop.</p>}
      <Onward />
    </Card>
  );
}

function Nothing() {
  return (
    <Card as="div" className="rc-end">
      <h2>Nothing to look back at today</h2>
      <p>Some days after you finish a lesson, a question or two about it shows up on Home and in the course.</p>
      <Onward />
    </Card>
  );
}

/** Back to the one next step. */
function Onward() {
  const { now } = usePath();
  return now ? <ButtonLink variant="primary" href={stepHref(now)}>{now.action}</ButtonLink> : <ButtonLink href={pageHref('dashboard')}>Back to Home</ButtonLink>;
}
