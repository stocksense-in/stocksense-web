'use client';
// For someone who owns things already: what they have, what it comes to with this money, and why this much of it goes into shares. The sums are in
// fitNew() in lib/wholePlan.ts.
import type { Mode } from '@/lib/invest';
import type { Fit } from '@/lib/wholePlan';
import { Choice, percent, rupees, yearsText } from '../plan/basics';

const SAYS: Record<Fit['says'], (o: { shares: string; usual: string; years: number }) => string> = {
  over: () => 'You have more than that already, so none of this goes into shares.',
  some: o => `To get there, ${o.shares} of this goes into shares, not the usual ${o.usual}.`,
  under: o => `You have less than that. So this gets all that ${yearsText(o.years)} allow in shares, ${o.shares}, and not more: a fall would hit this money hardest.`,
  close: o => `You’re close to that, so shares get their usual part of this: ${o.shares}.`,
};

export function WholeNote({ fit: f, least, mode, years, invested, shares, usual, differs, alone, onAlone }: {
  fit: Fit; /** What they have may be more. */ least: boolean; mode: Mode; years: number; invested: number; /** Of this money, in shares: here, and by the usual split. */ shares: number; usual: number;
  /** Whether it changes the plan. */ differs: boolean; alone: boolean; onAlone: (v: boolean) => void;
}) {
  const per = mode === 'monthly' ? ' a month' : '';
  return (
    <div className="iv-whole">
      <h3 id="iv-whole">With what you have already</h3>
      <p>You have {least ? 'at least ' : ''}<strong className="nx-num">{rupees(f.before)}</strong>, with {f.has >= 1 ? <>{rupees(f.has)} ({percent(f.has / f.before)})</> : 'none'} in shares. {mode === 'monthly' ? `A year of ${rupees(invested)} a month makes it` : `This ${rupees(invested)} makes it`} {rupees(f.after)}, and your plan has {rupees(f.plan)} ({percent(f.plan / f.after)}) of that in shares.</p>
      <p>{alone && differs ? 'This plan leaves that out, and splits the money as if it were all you have.' : SAYS[f.says]({ shares: `${rupees(shares)}${per}`, usual: `${rupees(usual)}${per}`, years })} Nothing you own has to be sold.{mode === 'monthly' && f.says !== 'close' ? ' Look again in a year.' : ''}</p>
      {differs ? <Choice labelledBy="iv-whole" value={alone ? 'alone' : 'fit'} onChange={v => onAlone(v === 'alone')} options={[{ id: 'fit', label: 'Fit it to what I have' }, { id: 'alone', label: 'Split it on its own' }]} /> : null}
    </div>
  );
}
