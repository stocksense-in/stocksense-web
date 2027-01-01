'use client';
// "Could you have seen it coming?": real companies' filed figures on a past day, read before their name is told.
// Everything comes from one file in the site itself (lib/data/spotTheTrouble.json), so the page works without the API.
// The rules and the words are in lib/spot.ts; marks are kept in this browser by lib/spotStore.ts.
import { useEffect, useState } from 'react';
import { forward, leave, nextRound, open, type SpotDoc } from '@/lib/spot';
import { useSpot } from '@/lib/spotStore';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { ErrorState, Loading, Skeleton } from '../ui/State';
import { focusOn } from './plan/basics';
import { Reading } from './spot/Reading';
import { RevealView } from './spot/Reveal';
import { Start } from './spot/Start';
import './spot.css';

const load = () => import('@/lib/data/spotTheTrouble.json').then(m => m.default as unknown as SpotDoc);

export function SpotPage() {
  const [doc, setDoc] = useState<SpotDoc | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [saved, update] = useSpot();
  useEffect(() => {
    let alive = true;
    load().then(d => { if (alive) setDoc(d); }, () => { if (alive) setDoc(null); });
    return () => { alive = false; };
  }, [attempt]);

  const now = saved?.now ?? null;
  const round = doc?.rounds.find(r => r.id === now?.id);
  const go = (change: Parameters<typeof update>[0], to: string) => { update(change); window.scrollTo({ top: 0 }); focusOn(to); };
  const next = doc && saved ? nextRound(doc, saved) : null;
  const goHome = () => go(leave, 'spot-start');

  return (
    <div className="st" data-reading={!!round || undefined}>
      <PageHeader title="Could you have seen it coming?" sub="Real companies’ figures as they stood on a past day, without the name. Mark what worries you, then see who it was and what happened." />
      {doc === undefined || saved === null ? (
        <Card><Loading what="the companies"><Skeleton w="40%" h={28} /><Skeleton h={260} /></Loading></Card>
      ) : doc === null ? (
        <Card><ErrorState title="We couldn’t load the companies" onRetry={() => { setDoc(undefined); setAttempt(a => a + 1); }}>What you marked so far is saved. Check your connection and try again.</ErrorState></Card>
      ) : !now || !round ? (
        <Start doc={doc} saved={saved} next={next} onOpen={id => go(s => open(s, id), 'spot-at')} />
      ) : now.step === 'reveal' ? (
        <RevealView key={round.id} doc={doc} round={round} picks={now.picks} next={next} onNext={() => (next ? go(s => open(s, next.id), 'spot-at') : goHome())} onHome={goHome} />
      ) : (
        <Reading key={round.id} doc={doc} round={round} now={now} update={update} onForward={() => go(forward, 'spot-at')} onHome={goHome} />
      )}
    </div>
  );
}
