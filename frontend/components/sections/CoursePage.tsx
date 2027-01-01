'use client';
// "Start here: learn to invest": nine short lessons for complete beginners, each ending in a
// three-question quiz and one thing to try on the site. The lessons and the progress rules are in
// lib/course.ts; progress is saved in this browser by lib/courseStore.ts.
import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { lessonFromPath } from '@/lib/addresses';
import type { Page } from '@/lib/types';
import {
  chargesExplained, finished, LESSONS, lessonById, nextLesson, PASS, passed, percentDone, score, START, type Lesson, type Progress,
} from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { CHARGES, charges } from '@/lib/paper';
import { TEXT_DAY } from '@/lib/rules';
import { fmtRupees } from '@/lib/api';

const mono: React.CSSProperties = { fontFamily: 'var(--f-mono)' };
const para: React.CSSProperties = { fontSize: 12.5, color: 'var(--cream-dim)', lineHeight: 1.75, margin: '0 0 12px' };

export function CoursePage({ onNav }: { onNav: (p: Page) => void }) {
  const { progress, open, result, reset } = useCourse();
  // A lesson's own address opens it. This page shows the first course only.
  const named = lessonFromPath(usePathname());
  const [openId, setOpenId] = useState<string | null>(LESSONS.some(l => l.id === named) ? named : null);
  const root = useRef<HTMLDivElement>(null);
  const lesson = openId ? lessonById(openId) ?? null : null;

  // Each lesson starts at its top, not wherever the last one was scrolled to.
  useEffect(() => { root.current?.closest('.content')?.scrollTo({ top: 0 }); }, [openId]);

  const start = (id: string) => { open(id); setOpenId(id); };

  if (lesson) {
    const i = LESSONS.indexOf(lesson);
    return (
      <div ref={root}>
        <LessonView
          key={lesson.id}
          lesson={lesson}
          n={i + 1}
          progress={progress}
          onResult={c => result(lesson.id, c)}
          onNav={onNav}
          onBack={() => setOpenId(null)}
          onPrev={i > 0 ? () => start(LESSONS[i - 1].id) : null}
          onNext={i < LESSONS.length - 1 ? () => start(LESSONS[i + 1].id) : null}
        />
      </div>
    );
  }

  const next = nextLesson(progress, START);
  const pct = percentDone(progress);
  const started = progress.done.length > 0 || Object.keys(progress.best).length > 0 || progress.last != null;

  return (
    <div ref={root}>
      <div className="card card-gold" style={{ marginBottom: 12 }}>
        <div className="ct" style={{ color: 'var(--gold)' }}>Start here · learn to invest</div>
        <div style={{ fontFamily: 'var(--f-display)', fontSize: 22, fontWeight: 700, color: 'var(--cream)', marginBottom: 6 }}>
          From your first rupee to your first trade
        </div>
        <p style={{ ...para, maxWidth: 680 }}>
          Nine short lessons for complete beginners in India: why to invest, what the choices are, how buying a share
          actually works and what it costs, and the habits that keep a mistake small. Each ends with three quick
          questions; get {PASS} of 3 right to complete it.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="bar-track" style={{ flex: '1 1 240px', maxWidth: 420 }}
            role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Course progress">
            <div className="bar-fill" style={{ width: `${pct}%`, background: 'var(--gold)' }} />
          </div>
          <span style={{ fontSize: 10, color: 'var(--cream-mute)', ...mono }}>
            {progress.done.length} of {LESSONS.length} lessons complete
          </span>
        </div>
        {next && (
          <button className="btn-gold-main" onClick={() => start(next.id)}>
            <span>
              {started ? 'Continue' : 'Start'}: lesson {LESSONS.indexOf(next) + 1} · {next.title} →
            </span>
          </button>
        )}
      </div>

      {finished(progress) && (
        <div className="card" style={{ marginBottom: 12, borderColor: 'rgba(0,230,118,0.25)', background: 'rgba(0,230,118,0.03)' }}>
          <div className="ct" style={{ color: 'var(--green)' }}>Course complete</div>
          <div style={{ fontFamily: 'var(--f-display)', fontSize: 20, fontWeight: 700, color: 'var(--cream)', marginBottom: 6 }}>
            You&apos;re ready for your first paper trade
          </div>
          <p style={{ ...para, maxWidth: 680 }}>
            Pick a company you have read about, choose an amount that keeps it to a modest share of the portfolio, set a
            stop loss when you buy, and watch the charges on the order. It is virtual money at real prices, so the only
            cost of a mistake is the lesson.
          </p>
          <button className="btn-gold-main" onClick={() => onNav('paper')}><span>Open Paper Trading →</span></button>
        </div>
      )}

      <div className="ct" style={{ marginBottom: 10 }}>Lessons</div>
      <div className="split" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
        {LESSONS.map((l, i) => {
          const done = progress.done.includes(l.id);
          const best = progress.best[l.id];
          return (
            <button key={l.id} className={`mission-card${done ? ' done' : ''}`} onClick={() => start(l.id)}
              style={{ textAlign: 'left', font: 'inherit', color: 'inherit', width: '100%' }}>
              <div className={`m-ic ${done ? 'm-ic-green' : 'm-ic-gold'}`}>{done ? '✓' : i + 1}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3, color: 'var(--cream)' }}>{l.title}</div>
              <div style={{ fontSize: 9, fontWeight: 500, letterSpacing: '1px', textTransform: 'uppercase', ...mono,
                color: done ? 'var(--green)' : 'var(--cream-mute)' }}>
                {done ? `Completed · quiz ${best}/3`
                  : best != null ? `Quiz ${best}/3 · try again`
                  : `${l.minutes} min read`}
                {!done && next?.id === l.id && started ? ' · up next' : ''}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6, maxWidth: 720 }}>
          This course is education, not investment advice: StockSense is not registered with SEBI as an investment
          adviser, and nothing here tells you to buy or sell anything. Your progress is saved in this browser.
        </div>
        {started && (
          <button className="btn-ghost" style={{ fontSize: 10 }}
            onClick={() => { if (window.confirm('Clear your course progress in this browser?')) reset(); }}>
            Start over
          </button>
        )}
      </div>
    </div>
  );
}

function LessonView({ lesson, n, progress, onResult, onNav, onBack, onPrev, onNext }: {
  lesson: Lesson;
  n: number;
  progress: Progress;
  onResult: (correct: number) => void;
  onNav: (p: Page) => void;
  onBack: () => void;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.quiz.map(() => null));
  const [checked, setChecked] = useState(false);
  const done = progress.done.includes(lesson.id);
  const correct = score(lesson, answers);
  const all = answers.every(a => a != null);

  const check = () => { setChecked(true); onResult(correct); };
  const retry = () => { setAnswers(lesson.quiz.map(() => null)); setChecked(false); };

  return (
    <div style={{ maxWidth: 820 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button className="btn-ghost" style={{ fontSize: 10 }} onClick={onBack}>← All lessons</button>
        <span className="pill pill-gold">Lesson {n} of {LESSONS.length}</span>
        {done && <span className="pill pill-g">Completed</span>}
        <span style={{ fontSize: 10, color: 'var(--cream-mute)', ...mono }}>{lesson.minutes} min read</span>
      </div>

      <div className="card" style={{ marginBottom: 12, padding: '20px 22px' }}>
        <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 24, fontWeight: 700, color: 'var(--cream)', margin: '0 0 14px' }}>
          {lesson.title}
        </h2>
        {lesson.body.map((t, i) => <p key={i} style={para}>{t}</p>)}
        {lesson.charges && <ChargesBlock />}
        {lesson.links && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 14px' }}>
            {lesson.links.map(l => (
              <button key={l.page} className="btn-ghost" style={{ fontSize: 10 }} onClick={() => onNav(l.page)}>{l.label} →</button>
            ))}
          </div>
        )}
        <div className="nudge" style={{ fontSize: 11.5 }}>
          <strong style={{ letterSpacing: '1px', textTransform: 'uppercase', fontSize: 9, ...mono }}>Key takeaway</strong>
          <div style={{ marginTop: 4, color: 'var(--cream)' }}>{lesson.takeaway}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12, padding: '18px 22px' }}>
        <div className="ct">Quick check · 3 questions · {PASS} right to complete</div>
        {lesson.quiz.map((q, qi) => (
          <fieldset key={qi} style={{ border: 'none', padding: 0, margin: '0 0 16px' }}>
            <legend style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--cream)', marginBottom: 8, lineHeight: 1.5 }}>
              {qi + 1}. {q.q}
            </legend>
            <div style={{ display: 'grid', gap: 6 }}>
              {q.options.map((o, oi) => {
                const chosen = answers[qi] === oi;
                const tone = !checked ? undefined
                  : o.correct ? 'var(--green)'
                  : chosen ? 'var(--red)' : undefined;
                return (
                  <button key={oi} type="button" disabled={checked} aria-pressed={chosen}
                    className={`seg-btn${chosen ? ' active' : ''}`}
                    onClick={() => setAnswers(a => a.map((x, i) => i === qi ? oi : x))}
                    style={{ textAlign: 'left', lineHeight: 1.5, cursor: checked ? 'default' : 'pointer',
                      ...(tone ? { borderColor: tone, color: tone } : {}) }}>
                    {checked && o.correct ? '✓ ' : checked && chosen ? '✗ ' : ''}{o.text}
                  </button>
                );
              })}
            </div>
            {checked && (
              <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.6, marginTop: 8 }}>{q.why}</div>
            )}
          </fieldset>
        ))}
        {!checked ? (
          <button className="btn-gold-main" onClick={check} disabled={!all} style={all ? undefined : { opacity: 0.5, cursor: 'default' }}>
            <span>{all ? 'Check my answers' : 'Answer all three to check'}</span>
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: passed(correct) ? 'var(--green)' : 'var(--red)' }}>
              {correct} of 3 right · {passed(correct) ? 'lesson complete ✓' : `you need ${PASS} — re-read the lesson and try again`}
            </div>
            <button className="btn-ghost" style={{ fontSize: 10 }} onClick={retry}>Try the quiz again</button>
          </div>
        )}
      </div>

      <div className="card card-gold" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="ct" style={{ color: 'var(--gold)', marginBottom: 4 }}>Try it</div>
          <div style={{ fontSize: 12.5, color: 'var(--cream)' }}>{lesson.tryIt.label}</div>
        </div>
        <button className="btn-gold-main" onClick={() => onNav(lesson.tryIt.page)}><span>Go →</span></button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        {onPrev ? <button className="btn-ghost" onClick={onPrev}>← Previous lesson</button> : <span />}
        {onNext
          ? <button className="btn-ghost" onClick={onNext}>Next lesson →</button>
          : <button className="btn-ghost" onClick={onBack}>Back to all lessons →</button>}
      </div>
    </div>
  );
}

// Lesson 4: the charges on a delivery trade, at the rates the Paper Trading simulator uses.
const EXAMPLE = 10_000;

function ChargesBlock() {
  const buy = charges('BUY', EXAMPLE, TEXT_DAY);
  const sell = charges('SELL', EXAMPLE, TEXT_DAY);
  const both = buy.total + sell.total;
  const rows: [string, number, number][] = [
    ['STT', buy.stt, sell.stt],
    ['Stamp duty', buy.stamp, sell.stamp],
    ['Exchange charge', buy.exchange, sell.exchange],
    ['SEBI fee', buy.sebi, sell.sebi],
    ['GST', buy.gst, sell.gst],
    ['DP charge', buy.dp, sell.dp],
  ];
  const cell: React.CSSProperties = { padding: '5px 10px', borderBottom: '1px solid var(--border)', fontSize: 11, ...mono };
  return (
    <div style={{ margin: '0 0 14px' }}>
      <ul style={{ margin: '0 0 12px', paddingLeft: 18 }}>
        {chargesExplained(CHARGES).map(t => (
          <li key={t} style={{ fontSize: 12, color: 'var(--cream-dim)', lineHeight: 1.7 }}>{t}</li>
        ))}
      </ul>
      <div style={{ fontSize: 11, color: 'var(--cream-mute)', marginBottom: 6 }}>
        Buying {fmtRupees(EXAMPLE, 0)} of shares and later selling them at the same price:
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', minWidth: 300, marginBottom: 10 }}>
          <thead>
            <tr>
              <th style={{ ...cell, textAlign: 'left', color: 'var(--cream-mute)', fontWeight: 500 }}>Charge</th>
              <th style={{ ...cell, textAlign: 'right', color: 'var(--cream-mute)', fontWeight: 500 }}>Buy</th>
              <th style={{ ...cell, textAlign: 'right', color: 'var(--cream-mute)', fontWeight: 500 }}>Sell</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, b, s]) => (
              <tr key={name}>
                <td style={{ ...cell, color: 'var(--cream-dim)' }}>{name}</td>
                <td style={{ ...cell, textAlign: 'right', color: 'var(--cream-dim)' }}>{fmtRupees(b)}</td>
                <td style={{ ...cell, textAlign: 'right', color: 'var(--cream-dim)' }}>{fmtRupees(s)}</td>
              </tr>
            ))}
            <tr>
              <td style={{ ...cell, color: 'var(--cream)', fontWeight: 600 }}>Total</td>
              <td style={{ ...cell, textAlign: 'right', color: 'var(--gold)' }}>{fmtRupees(buy.total)}</td>
              <td style={{ ...cell, textAlign: 'right', color: 'var(--gold)' }}>{fmtRupees(sell.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p style={para}>
        That is {fmtRupees(both)} for the round trip, about {(100 * both / EXAMPLE).toFixed(2)}% of the amount, so the
        price has to rise by about that much before the trade makes anything. Your broker may add brokerage on top. The
        Paper Trading page charges exactly these amounts on every practice order, so you can see them before risking
        real money.
      </p>
    </div>
  );
}
