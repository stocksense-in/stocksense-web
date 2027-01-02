'use client';
// "Your first SIP": a first purchase of a fund, rehearsed from the KYC to selling, with the reader's own numbers.
// The dates, units and limits are in lib/firstSip.ts; what is saved, in lib/firstSipStore.ts; the sources, in docs/course-sources.md.
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { asked, move, STAGES, start, type Run, type Saved, type Stage } from '@/lib/firstSip';
import { useFirstSip } from '@/lib/firstSipStore';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { laterPanel, useLater } from '../ui/later';
import { Loading, Skeleton } from '../ui/State';
import { focusOn } from './plan/basics';
import { Checks, Done } from './sip/Done';
import type { StepProps } from './sip/parts';
import { Setup } from './sip/Setup';
import './checkup.css';
import './plan.css';
import './order.css';
import './sip.css';

const STEPS = ['Start', 'KYC', 'Where', 'Fund', 'Payment', 'First month', 'Later', 'Your list'];
const LOAD = {
  kyc: () => import('./sip/Kyc').then(m => m.KycStep), where: () => import('./sip/Where').then(m => m.WhereStep), plan: () => import('./sip/Names').then(m => m.NamesStep),
  pay: () => import('./sip/Pay').then(m => m.PayStep), first: () => import('./sip/First').then(m => m.FirstStep), later: () => import('./sip/Later').then(m => m.LaterStep),
};
const step = (s: keyof typeof LOAD) => laterPanel('the next step', LOAD[s]);
const VIEWS: Record<Exclude<Stage, 'done'>, React.ComponentType<StepProps>> = { kyc: step('kyc'), where: step('where'), plan: step('plan'), pay: step('pay'), first: step('first'), later: step('later') };
const loadSteps = () => Promise.all(Object.values(LOAD).map(load => load()));

const waiting = <Card><Loading what="your rehearsal"><Skeleton w="40%" h={28} /><Skeleton h={220} /></Loading></Card>;

export function FirstSipPage() {
  return (
    <div className="fo fs">
      <PageHeader title="Your first SIP, rehearsed" sub="Everything a fund house or an app will ask, with your own numbers and nothing at stake. See what each answer leads to." />
      <Suspense fallback={waiting}><Rehearse /></Suspense>
    </div>
  );
}

function Rehearse() {
  useLater(loadSteps);
  const [saved, update] = useFirstSip();
  const query = asked(useSearchParams());
  // A link with a goal, a plan or a fund starts at the set-up, even with a rehearsal under way.
  const [linked, setLinked] = useState(query.goal !== null || query.fund !== null || query.amount !== null);
  const run = linked ? null : saved?.now ?? null;
  const at = run ? STAGES.indexOf(run.stage) + 1 : 0;
  const loaded = saved !== null;
  useEffect(() => { if (loaded && window.location.hash === '#before-real') document.getElementById('before-real')?.scrollIntoView(); }, [loaded]);

  // Each step starts at its top, for the eye and for screen readers.
  const go = (change: (s: Saved) => Saved) => {
    update(change);
    if (linked) {
      setLinked(false);
      window.history.replaceState(null, '', window.location.pathname); // so that coming back, or a reload, carries on
    }
    window.scrollTo({ top: 0 });
    focusOn('sip-at');
  };
  const set = (r: Partial<Run>) => update(s => (s.now ? { ...s, now: { ...s.now, ...r } } : s));
  const View = run && run.stage !== 'done' ? VIEWS[run.stage] : null;
  const back = () => go(s => move(s, -1));

  if (saved === null) return waiting;
  // The list for real money comes after a rehearsal, or when a link or a tick asks for it.
  const soon = !run && !saved.been && !saved.checks.length && window.location.hash !== '#before-real';
  return (
    <div className="nx-stack fo-stack" data-doing={View ? true : undefined}>
      <ol className="fo-steps" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} data-past={i < at || undefined}><span className="nx-num">{i + 1}</span>{s}</li>)}
      </ol>
      {!run ? <Setup query={query} open={linked && saved.now?.stage !== 'done' ? saved.now : null} onCarryOn={() => go(s => s)} onStart={r => go(s => start(s, r))} />
        : View ? <View key={run.stage} run={run} set={set} onNext={() => go(s => move(s, 1))} onBack={back} />
          : <Done run={run} onGo={stage => go(s => (s.now ? { ...s, now: { ...s.now, stage } } : s))} onBack={back} onAgain={() => go(s => ({ ...s, now: null }))} />}
      {View ? null : soon ? <Disclosure summary="For later: the list before real money"><Checks saved={saved} update={update} /></Disclosure> : <Checks saved={saved} update={update} />}
    </div>
  );
}
