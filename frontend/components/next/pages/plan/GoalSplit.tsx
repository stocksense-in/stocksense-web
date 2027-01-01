'use client';
// How a goal's money is split, on the goal while it is planned and once it is followed. The rule is splitMoney() in
// lib/invest.ts, the same as on Money to invest. A goal saved before that rule keeps its own split until someone changes it.
import { useState } from 'react';
import { categories, SPLIT_RULES, type Goal, type Risk } from '@/lib/goals';
import { apportion, effectiveMix, goalMoney, MIN_SLICE, splitBefore, splitMoney, worthChanging, type Asset, type Mode } from '@/lib/invest';
import { useProfile } from '@/lib/profileStore';
import { Button } from '../../ui/Button';
import { laterSheet } from '../../ui/later';
import { Icon } from '../../ui/Icon';
import { DepositOrFund } from './DepositOrFund';
import { AimNote, ASSET, kindName, partsOf, rupees, SplitList, type Part } from './parts';

const StockSheet = laterSheet(() => import('../invest/StockSheet').then(m => m.StockSheet));
const FundSheet = laterSheet(() => import('./FundSheet').then(m => m.FundSheet));

const SAY: Record<Asset, string> = { emergency: 'the emergency fund', equity: 'shares', both: 'one fund that holds shares and bonds', stocks: 'shares you pick yourself', debt: 'bonds', gold: 'gold' };
const listed = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');

export function GoalSplit({ goal: g, amount, mode, years, risk, onUse }: {
  goal: Pick<Goal, 'kind' | 'split'>; amount: number; mode: Mode; /** Until the money is needed. */ years: number; risk: Risk; /** Takes the newer split. */ onUse: () => void;
}) {
  const [shown, setSheet] = useState<Asset | null>(null);
  const { profile } = useProfile();
  const now = splitMoney({ amount, mode, years, risk, kind: g.kind }, SPLIT_RULES);
  const newer = g.split === 2, per = mode === 'monthly' ? ' a month' : '';

  const cats = categories(SPLIT_RULES.startYears(years, risk, g.kind), risk, g.kind), was = splitBefore(amount, now.target);
  const old = (['equity', 'debt', 'gold'] as const).filter(a => was[a] > 0), pcts = apportion(old.map(a => now.target[a]), 100);
  const all: Part[] = newer ? partsOf(now.slices) : old.map((asset, i) => ({ asset, amount: was[asset], pct: pcts[i], sub: cats[asset].map(c => kindName(c.name)).join(', ') }));
  // An emergency fund goes by that name here too, as on Money to invest: what holds it is in the line below.
  const safe = g.kind === 'emergency', parts = safe ? all.map(p => ({ ...p, asset: p.asset === 'debt' ? 'emergency' as const : p.asset })) : all;
  const sheet = safe && shown === 'emergency' ? 'debt' : shown;
  const offer = !newer && worthChanging(amount, mode, now.target, now.slices);
  const small = old.filter(a => was[a] < MIN_SLICE[mode] && !now.slices.some(s => s.asset === a)); // the newer split may keep a small part
  const money = all.find(p => p.asset === sheet)?.amount ?? 0;

  return (
    <>
      <SplitList parts={parts} onOpen={setSheet} />
      {newer ? <AimNote years={years} target={now.target} slices={now.slices} mode={mode} /> : null}
      <DepositOrFund held={newer ? effectiveMix(now.slices) : now.target} />
      {offer ? (
        <div className="pl-heed pl-newer"><Icon name="info" size={18} />
          <div>
            <p><strong>There is a newer split.</strong> It puts {listed(partsOf(now.slices).map(p => `${rupees(p.amount)}${per} in ${SAY[p.asset]}`))}, in as few funds as do the job.{small.length ? ` In yours, ${small.map(a => `${rupees(was[a])} for ${SAY[a]}`).join(' and ')} is too little for a fund of its own.` : ''} Yours stays as it is until you change it.</p>
            <p className="nx-row"><Button size="sm" onClick={onUse}>Use the newer split</Button></p>
          </div>
        </div>
      ) : null}
      {sheet === 'stocks' ? <StockSheet open onClose={() => setSheet(null)} amount={money} mode={mode} risk={risk} years={Math.max(1, Math.floor(years))} sectors={profile?.sectors ?? []} />
        : newer ? <FundSheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet ? ASSET[shown!].name : ''} mode={mode} parts={now.slices.filter(s => s.asset === sheet)} />
        : <FundSheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet ? ASSET[shown!].name : ''} shared={{ amount: money, mode }} parts={sheet && sheet in cats ? cats[sheet as keyof typeof cats].map(c => ({ kind: c.name, why: c.why })) : []} />}
    </>
  );
}

/** What is saved already counts as invested too. People read that as the monthly amount only, and leave it in the bank. */
export function SavedSplit({ goal: g, risk }: { goal: Pick<Goal, 'kind' | 'years' | 'saved'>; risk: Risk }) {
  const { slices } = splitMoney(goalMoney(g, 0, risk), SPLIT_RULES);
  return <p>The sums count your {rupees(g.saved)} as invested too, not as lying in a bank account. By the same years and risk: {listed(partsOf(slices).map(p => `${rupees(p.amount)} in ${SAY[p.asset]}`))}.</p>;
}
