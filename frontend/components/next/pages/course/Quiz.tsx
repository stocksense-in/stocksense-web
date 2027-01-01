'use client';
import { useEffect, useRef, useState } from 'react';
import { listOf, score, type Lesson, type QuizOption } from '@/lib/courseLesson';
import { nextLesson, PASS, passed, type Progress } from '@/lib/courseOutline';
import { pageHref } from '@/lib/nav';
import { stepHref, usePath } from '../../path/usePath';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { OnYourPhone } from './OnYourPhone';
import { useCourseText } from './language';

/** The answers to one question, inside its fieldset. Once checked, the right one and a wrong choice say so in words. */
export function Options({ name, options, chosen, checked, onChoose }: { name: string; options: QuizOption[]; chosen: number | null; checked: boolean; onChoose: (i: number) => void }) {
  const { t } = useCourseText();
  return options.map((o, i) => {
    const mine = chosen === i;
    const mark = !checked ? null : o.correct ? 'right' : mine ? 'wrong' : null;
    return (
      <label key={o.text} className="cp-option" data-mark={mark ?? undefined}>
        <input type="radio" name={name} checked={mine} disabled={checked} onChange={() => onChoose(i)} />
        <span>{o.text}</span>
        {mark ? <span className="cp-verdict"><Icon name={mark === 'right' ? 'check' : 'close'} size={16} />{mark === 'wrong' ? t('Not quite') : mine ? t('Right') : t('The answer')}</span> : null}
      </label>
    );
  });
}

/** Three questions, marked together, each with its reason. Two right completes the lesson. */
export function Quiz({ lesson, progress, onResult }: { lesson: Lesson; progress: Progress; onResult: (correct: number) => void }) {
  const { hindi, t, text, title, href } = useCourseText();
  const quiz = text(lesson).quiz;
  const empty = () => lesson.quiz.map((): number | null => null);
  const [answers, setAnswers] = useState(empty);
  const [checked, setChecked] = useState(false);
  const [missing, setMissing] = useState<number | null>(null);
  const root = useRef<HTMLFormElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  const tries = useRef(0);
  const correct = score(lesson, answers);
  const { now: after, owner } = usePath(); // the course is done: on to the next step, not back to a list
  // An owner came for this one lesson, and their path goes on from it.
  const next = owner && after && lesson.id === 'selling' ? null : nextLesson(progress, listOf(lesson.id));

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
      <SectionHeader id="cp-quiz" title={t('Quick check')} sub={t('Get {n} of 3 right to finish the lesson.', { n: PASS })} />
      <form ref={root} onSubmit={e => { e.preventDefault(); check(); }}>
        {quiz.map((q, qi) => (
          <fieldset key={q.q} aria-describedby={checked ? `cp-why-${qi}` : missing === qi ? `cp-gap-${qi}` : undefined}>
            <legend>{qi + 1}. {q.q}</legend>
            <Options name={`cp-q${qi}`} options={q.options} chosen={answers[qi]} checked={checked}
              onChoose={oi => { setAnswers(a => a.map((x, i) => (i === qi ? oi : x))); if (missing === qi) setMissing(null); }} />
            {checked ? <p className="cp-why" id={`cp-why-${qi}`}>{q.why}</p>
              : missing === qi ? <p className="nx-error" id={`cp-gap-${qi}`} role="alert"><Icon name="alert" size={16} />{t('Pick an answer here first.')}</p> : null}
          </fieldset>
        ))}
        {checked ? (
          <div className="cp-result" ref={outcome} tabIndex={-1}>
            <p>
              <strong>{t('{n} of 3. ', { n: correct })}</strong>
              {passed(correct) ? t('Lesson done.') : t('You need {n}. The reasons are under each question.', { n: PASS })}
            </p>
            <div className="nx-row cp-result-do">
              {!passed(correct) ? <Button variant="primary" onClick={retry}>{t('Try again')}</Button>
                : next ? <ButtonLink variant="primary" href={href(next)}>{t('Next: {title}', { title: title(next) })}</ButtonLink>
                : after && !hindi ? <ButtonLink variant="primary" href={stepHref(after)}>Next: {after.title[0].toLowerCase()}{after.title.slice(1)}</ButtonLink>
                : <ButtonLink variant="primary" href={after ? stepHref(after) : pageHref('dashboard')}>{t('See what to do next')}</ButtonLink>}
            </div>
            {passed(correct) ? <OnYourPhone /> : null}
          </div>
        ) : (
          <div className="cp-bar cp-bar-quiz"><Button variant="primary" type="submit">{t('Check my answers')}</Button></div>
        )}
      </form>
    </Card>
  );
}
