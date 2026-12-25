'use client';
import Link from 'next/link';
import { lessonQuery } from '@/lib/course';
import { NAMES, paysCommission, planName, type PlanPick, type Run } from '@/lib/firstSip';
import { pageHref } from '@/lib/nav';
import { gapPct, SAME } from '@/lib/regular';
import { BarList } from '../../ui/BarList';
import { Disclosure } from '../../ui/Disclosure';
import { percent, rupees, yearsText } from '../plan/parts';
import { about, Ask, Rehearsal, Step, type StepProps } from './parts';
import { lessOf } from './Where';

/** Whose cost it is, said each time: this fund's own, the middle of similar ones, or an example. */
function gapFrom(r: Run): string {
  const { gap, gapYears, from, category } = r.fund, over = gapYears === 1 ? 'over the last year' : `a year over ${gapYears} years`;
  return from === 'fund' ? `This fund’s regular plan earned ${gapPct(gap)} less ${over}, measured from both plans’ unit values.`
    : from === 'similar' ? `We couldn’t measure this fund’s own regular plan. In the middle ${category} fund, the regular plan earned ${gapPct(gap)} less ${over}, so that’s what we used.`
      : `For this example we used ${gapPct(gap)} a year, the middle figure for large cap funds.`;
}

const TITLE: Record<PlanPick, (less: string, years: string) => string> = {
  plain: (less, years) => `This one is the regular plan: about ${less} less after ${years}`, regular: (less, years) => `The regular plan: about ${less} less after ${years}`,
  direct: (less, years) => `The direct plan: about ${less} stays yours after ${years}`, idcw: () => 'Direct, but it pays your own money back to you',
};

export function NamesStep({ run, set, onNext, onBack }: StepProps) {
  const o = lessOf(run), less = about(o.less), years = yearsText(run.years), p = run.pick, same = run.fund.gap < SAME;
  return (
    <Step title="Pick the fund from the list" sub={<>You searched for “{run.fund.name}”. Four lines came back.</>} missing={p ? null : 'Pick one of the four.'} next="Next: set up the payment" onNext={onNext} onBack={onBack}>
      <Rehearsal />
      <Ask title="Which one do you pick?" options={NAMES.map(n => ({ id: n.id, label: planName(run.fund.name, n.id) }))} value={p} onChange={pick => set({ pick })}>
        {p ? <>
          <h4>{same && p !== 'idcw' ? (paysCommission(p) ? 'The regular plan, which costs almost nothing extra here' : 'The direct plan') : TITLE[p](less, years)}</h4>
          {p === 'plain' ? <p>The name doesn’t say so. About one regular plan in five leaves the word out: 315 of the 1,713 we looked at on 21 December 2026. When neither word is there, stop and find out.</p> : null}
          {p === 'idcw' ? <>
            <p>IDCW means the fund pays some money out from time to time. It isn’t extra: the unit value falls by what is paid, part of it can be your own capital, and you owe income tax on it at your slab rate.</p>
            <p>The money you’re saving for {run.years} years leaves the fund on the way. With Growth it stays in.</p>
          </> : <>
            <p>{paysCommission(p) ? 'It holds the same things as the direct plan. A commission comes out of the fund every year for whoever sold it to you, whether they helped or not.' : 'It holds the same things as the regular plan, without a commission to a seller. That’s the whole difference.'}</p>
            {same ? null : <BarList max={o.direct} items={[
              { label: 'Direct plan', note: `if it grows ${percent(run.fund.rate)} a year`, value: o.direct, shown: about(o.direct) },
              { label: 'Regular plan', note: `${gapPct(run.fund.gap)} a year less`, value: o.regular, shown: about(o.regular) },
              { label: 'What you put in', value: o.put, shown: rupees(o.put) },
            ]} />}
          </>}
          <p className="nx-note">{gapFrom(run)}</p>
        </> : null}
      </Ask>
      <Disclosure summary="What we don’t know about this cost">
        <p>What the plans will cost in the years to come: fund houses change it, within SEBI’s limits. We measure the past from unit values, and don’t have the published yearly cost of every fund. The growth is an assumption, and tax isn’t counted.</p>
        <p>The four names are written the way lists write them. The real list for this fund may have more, or fewer.</p>
      </Disclosure>
      <Disclosure summary="If you already hold a regular plan">
        <p>Put new money into the direct plan. Moving the old units counts as a sale, so there can be tax, though no exit load within the same fund. <Link className="nx-text-link" href={pageHref('course', lessonQuery('regular-direct'))}>Regular or direct</Link> goes through it.</p>
      </Disclosure>
    </Step>
  );
}
