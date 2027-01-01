'use client';
// "Before you sell": why, how much, what reaches the bank, the order itself, and what the money is for. The sums, dates and words are in
// lib/sell.ts and lib/sellOrder.ts; what is saved, in lib/sellStore.ts; the sources, in docs/course-sources.md.
import { useEffect, useState } from 'react';
import { emptySaved, fromHash, STEPS, type Saved, type Step } from '@/lib/sell';
import { useSell } from '@/lib/sellStore';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { laterPanel, useLater } from '../ui/later';
import { Loading, Skeleton } from '../ui/State';
import { focusOn } from './plan/basics';
import type { SellStep } from './sell/parts';
import { WhatStep } from './sell/What';
import './checkup.css';
import './plan.css';
import './order.css';
import './sip.css';
import './tax.css';
import './sell.css';

const LOAD = {
  why: () => import('./sell/Why').then(m => m.WhyStep), much: () => import('./sell/Much').then(m => m.MuchStep), bank: () => import('./sell/Bank').then(m => m.BankStep),
  try: () => import('./sell/Try').then(m => m.TryStep), then: () => import('./sell/Then').then(m => m.ThenStep),
};
const VIEWS: Record<Exclude<Step, 'what'>, React.ComponentType<SellStep>> = {
  why: laterPanel('what to look at', LOAD.why), much: laterPanel('how much', LOAD.much), bank: laterPanel('what you’d get', LOAD.bank),
  try: laterPanel('the order', LOAD.try), then: laterPanel('what comes next', LOAD.then),
};
const loadSteps = () => Promise.all(Object.values(LOAD).map(load => load()));

export function SellPage() {
  useLater(loadSteps);
  const [saved, update] = useSell();
  // A link from a holding, a company or a goal starts there, even with another sale half thought through. It is read from after the #,
  // which no server sees, once the page is in the browser.
  const [from, setFrom] = useState<ReturnType<typeof fromHash> | null>(null);
  useEffect(() => {
    const read = () => { const f = fromHash(window.location.hash); setFrom(Object.keys(f).length ? f : {}); };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const linked = from !== null && Object.keys(from).length > 0;
  const step: Step = linked || !saved?.what ? 'what' : saved.step;
  const at = STEPS.findIndex(x => x.id === step);

  // Each step starts at its top, for the eye and for screen readers.
  const go = (change: (s: Saved) => Saved) => {
    update(change);
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname); // so that a reload carries on
    setFrom({});
    window.scrollTo({ top: 0 });
    focusOn('sip-at');
  };
  const to = (by: number) => go(s => ({ ...s, step: STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.findIndex(x => x.id === s.step) + by))].id }));
  const View = step === 'what' ? null : VIEWS[step];

  return (
    <div className="fo fs se">
      <PageHeader title="Before you sell" sub="Why, how much, what reaches your bank, and the order itself. We won’t tell you to sell or to keep. What you type stays in this browser." />
      {saved === null || from === null ? <Card><Loading what="what you were selling"><Skeleton w="40%" h={28} /><Skeleton h={220} /></Loading></Card> : (
        <div className="nx-stack fo-stack" data-doing={View ? true : undefined}>
          <ol className="fo-steps" aria-label="Steps">
            {STEPS.map((x, i) => <li key={x.id} aria-current={i === at ? 'step' : undefined} data-past={i < at || undefined}><span className="nx-num">{i + 1}</span>{x.label}</li>)}
          </ol>
          {View && saved.what ? <View key={step} s={{ ...saved, what: saved.what }} set={r => update(s => ({ ...s, ...r }))} onNext={() => to(1)} onBack={() => to(-1)} onAgain={() => go(() => emptySaved())} />
            : <WhatStep key={JSON.stringify(from)} saved={saved} from={from} onDone={(what, buys) => go(s => {
              const same = s.what?.kind === what.kind && s.what.name === what.name;
              return { ...(same ? s : { ...emptySaved(), total: s.total, others: s.others, days: s.days }), what, buys, step: 'why', qty: same && s.qty !== null && s.qty < buys.reduce((n, b) => n + b.qty, 0) ? s.qty : null };
            })} />}
        </div>
      )}
    </div>
  );
}
