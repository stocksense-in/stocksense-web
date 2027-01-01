'use client';
// "Live through a crash": real falls in steps (GET /learn/crashes), played one decision at a time.
// The sums and the words are in lib/crash.ts; games are kept in this browser by lib/crashStore.ts.
import { useEffect, useState } from 'react';
import { api, type CrashReplay } from '@/lib/api';
import { finish, holdToEnd, play, record, start } from '@/lib/crash';
import { useCrash } from '@/lib/crashStore';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { ErrorState, Loading, Skeleton } from '../ui/State';
import { Choose } from './crash/Choose';
import { Ending } from './crash/Ending';
import { focusOn } from './plan/basics';
import { Playing } from './crash/Playing';
import './plan.css';
import './crash.css';

export function CrashPage() {
  const [doc, setDoc] = useState<CrashReplay | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [saved, update] = useCrash();
  useEffect(() => {
    let alive = true;
    api.crashes().then(d => { if (alive) setDoc(d); });
    return () => { alive = false; };
  }, [attempt]);

  const game = saved?.now ?? null;
  const ep = doc?.episodes.find(e => e.id === game?.episode);
  const playing = !!game && !!ep && !play(ep, game).done;
  const begin = (episode: string, amount: number) => { update(s => start(s, episode, amount)); window.scrollTo({ top: 0 }); focusOn('crash-at'); };

  return (
    <div className="cr" data-playing={playing || undefined}>
      <PageHeader title="Live through a crash" sub="Real falls in Indian shares, one decision at a time. You won’t know what comes next, and neither did anyone then." />
      {doc === undefined || saved === null ? (
        <Card><Loading what="the falls"><Skeleton w="40%" h={28} /><Skeleton h={220} /></Loading></Card>
      ) : !doc?.episodes.length ? (
        <Card><ErrorState title="We couldn’t load the market history" onRetry={() => { setDoc(undefined); setAttempt(a => a + 1); }}>{game ? 'Your choices so far are saved. ' : ''}Check your connection and try again.</ErrorState></Card>
      ) : !game || !ep ? (
        <Choose episodes={doc.episodes} saved={saved} onStart={begin} onSee={g => { update(s => ({ ...s, now: g })); window.scrollTo({ top: 0 }); focusOn('crash-at'); }} />
      ) : playing ? (
        <Playing ep={ep} game={game}
          onChoose={c => update(s => record(s, ep, c))}
          onRest={() => { update(s => (s.now ? finish(s, ep, holdToEnd(ep, s.now)) : s)); }}
          onLeave={() => { update(s => ({ ...s, now: null })); focusOn('crash-choose'); }} />
      ) : (
        <Ending ep={ep} game={game} onAgain={() => begin(ep.id, game.amount)} onOther={() => { update(s => ({ ...s, now: null })); window.scrollTo({ top: 0 }); focusOn('crash-choose'); }} />
      )}
    </div>
  );
}
