'use client';
import { useEffect, useRef, useState } from 'react';
import { lessonHref } from '@/lib/addresses';
import { courseOf, nextLesson, PASS, passed, score, type Lesson, type Progress } from '@/lib/course';
import { pageHref } from '@/lib/nav';
import { stepHref, usePath } from '../../path/usePath';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';

/** Three questions, marked together, each with its reason. Two right completes the lesson. */
export function Quiz({ lesson, progress, onResult }: { lesson: Lesson; progress: Progress; onResult: (correct: number) => void }) {
  const empty = () => lesson.quiz.map((): number | null => null);
  const [answers, setAnswers] = useState(empty);
  const [checked, setChecked] = useState(false);
  const [missing, setMissing] = useState<number | null>(null);
  const root = useRef<HTMLFormElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  const tries = useRef(0);
  const correct = score(lesson, answers);
  const next = nextLesson(progress, courseOf(lesson));
  const { now: after } = usePath(); // the course is done: on to the next step, not back to a list

  const focusQuestion = (i: number) => root.current?.querySelectorAll('fieldset')[i]?.querySelector('input')?.focus();
  // After checking, on to the result; after "Try again", back to the first question.
  useEffect(() => {
    if (checked) outcome.current?.focus();
    else if (tries.current > 0) focusQuestion(0);
  }, [checked]);

  const check = () => {
    const gap = answers.indexOf(null);
    if (gap >= 0) { setMissing(gap); focusQuestion(gap); return; }
    tries.current++;
    setChecked(true);
    onResult(correct);
  };
  const retry = () => {
    setAnswers(empty());
    setChecked(false);
    setMissing(null);
  };

  return (
    <Card as="section" aria-labelledby="cp-quiz" className="cp-quiz">
      <SectionHeader id="cp-quiz" title="Quick check" sub={`Get ${PASS} of 3 right to finish the lesson.`} />
      <form ref={root} onSubmit={e => { e.preventDefault(); check(); }}>
        {lesson.quiz.map((q, qi) => (
          <fieldset key={q.q} aria-describedby={checked ? `cp-why-${qi}` : missing === qi ? `cp-gap-${qi}` : undefined}>
            <legend>{qi + 1}. {q.q}</legend>
            {q.options.map((o, oi) => {
              const chosen = answers[qi] === oi;
              const mark = !checked ? null : o.correct ? 'right' : chosen ? 'wrong' : null;
              return (
                <label key={o.text} className="cp-option" data-mark={mark ?? undefined}>
                  <input type="radio" name={`cp-q${qi}`} checked={chosen} disabled={checked}
                    onChange={() => { setAnswers(a => a.map((x, i) => (i === qi ? oi : x))); if (missing === qi) setMissing(null); }} />
                  <span>{o.text}</span>
                  {mark ? <span className="cp-verdict"><Icon name={mark === 'right' ? 'check' : 'close'} size={16} />{mark === 'wrong' ? 'Not quite' : chosen ? 'Right' : 'The answer'}</span> : null}
                </label>
              );
            })}
            {checked ? <p className="cp-why" id={`cp-why-${qi}`}>{q.why}</p>
              : missing === qi ? <p className="nx-error" id={`cp-gap-${qi}`} role="alert"><Icon name="alert" size={16} />Pick an answer here first.</p> : null}
          </fieldset>
        ))}
        {checked ? (
          <div className="cp-result" ref={outcome} tabIndex={-1}>
            <p>
              <strong>{correct} of 3. </strong>
              {passed(correct) ? 'Lesson done.' : `You need ${PASS}. The reasons are under each question.`}
            </p>
            <div className="nx-row cp-result-do">
              {!passed(correct) ? <Button variant="primary" onClick={retry}>Try again</Button>
                : next ? <ButtonLink variant="primary" href={lessonHref(next.id)}>Next: {next.title}</ButtonLink>
                : after ? <ButtonLink variant="primary" href={stepHref(after)}>Next: {after.title[0].toLowerCase()}{after.title.slice(1)}</ButtonLink>
                : <ButtonLink variant="primary" href={pageHref('dashboard')}>See what to do next</ButtonLink>}
            </div>
          </div>
        ) : (
          <div className="cp-bar cp-bar-quiz"><Button variant="primary" type="submit">Check my answers</Button></div>
        )}
      </form>
    </Card>
  );
}
