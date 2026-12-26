'use client';
// "Your next step": the beginner's path (lib/journey.ts) from what this browser has saved.
import React from 'react';
import type { Page } from '@/lib/types';
import { START_OUTLINE } from '@/lib/courseOutline';
import { useCourse } from '@/lib/courseStore';
import { useGoals } from '@/lib/goalsStore';
import { doneCount, next, steps } from '@/lib/journey';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useProfile } from '@/lib/profileStore';
import { useWatchlist } from '@/lib/watchlist';

export function JourneyCard({ onNav }: { onNav: (p: Page) => void }) {
  const { progress } = useCourse();
  const { state: goals } = useGoals();
  const { profile } = useProfile();
  const { portfolio } = usePaperPortfolio();
  const { list } = useWatchlist();

  const s = steps({
    lessonsDone: progress.done.length, lessonsTotal: START_OUTLINE.lessons.length, goals: goals?.goals.length ?? 0,
    profile: profile !== null, paperTrades: portfolio?.trades.length ?? 0, watched: list.length,
  });
  const n = next(s);
  const done = doneCount(s);

  return (
    <div className="card card-gold" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div className="ct" style={{ color: 'var(--gold)', marginBottom: 4 }}>{n ? 'Your next step' : 'You’re set up'}</div>
        <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', fontFamily: 'var(--f-mono)' }}>{done} of {s.length} done</div>
      </div>
      {n ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--cream)', fontFamily: 'var(--f-display)', marginBottom: 2 }}>{n.title}</div>
            <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.6 }}>{n.why}</div>
          </div>
          <button className="btn-gold-main" onClick={() => onNav(n.page)}><span>{n.action} →</span></button>
        </div>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.6, marginBottom: 12 }}>
          Every step is done. Keep practising, look at your goals once a month, and read a company&apos;s analysis before every real purchase.
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {s.map((x, i) => (
          <button key={x.id} onClick={() => onNav(x.page)} title={x.why}
            className={`pill ${x.done ? 'pill-g' : x === n ? 'pill-gold' : ''}`}
            style={{ cursor: 'pointer', fontSize: 8.5, border: x.done || x === n ? undefined : '1px solid var(--border)', background: x.done || x === n ? undefined : 'transparent', color: x.done || x === n ? undefined : 'var(--cream-mute)' }}>
            {x.done ? '✓' : i + 1} {x.title} · {x.progress}
          </button>
        ))}
      </div>
    </div>
  );
}
