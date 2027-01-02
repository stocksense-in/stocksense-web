'use client';
import Link from 'next/link';
import { useId } from 'react';
import { fundHref } from '@/lib/addresses';
import { useSavingWorks } from '@/lib/browserStorage';
import { practiceFundHref } from '@/lib/links';
import { CHECKS, type Kyc, limitOf, outgrows, paysCommission, planName, raisedTo, sincePay, type Run, type Saved, type Stage } from '@/lib/firstSip';
import { useGoals } from '@/lib/goalsStore';
import { pageHref } from '@/lib/nav';
import { SAME } from '@/lib/regular';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { rupees, yearsText } from '../plan/basics';
import { about, nth } from './parts';
import { lessOf, PLACES } from './Where';

const KYC: Record<Kyc, [string, string]> = {
  new: ['Not done yet', 'Do this first. Nothing can be bought until it’s accepted, which can take a few days.'],
  validated: ['Validated', 'You can start with any fund house.'],
  registered: ['Registered', 'A fund house that’s new to you will ask you to do it again with Aadhaar.'],
  hold: ['On hold or Rejected', 'Put this right first. Every purchase is refused until then.'],
  unsure: ['You don’t know yet', 'Look it up first, with your PAN. It’s free.'],
};

/** What was chosen, with what each choice comes to, and the way back to the goal. `onGo` opens the step where a choice was made. */
export function Done({ run, onBack, onAgain, onGo }: { run: Run; onBack: () => void; onAgain: () => void; onGo: (stage: Stage) => void }) {
  const { state } = useGoals();
  const goal = run.goal === null ? undefined : state?.goals.find(g => g.id === run.goal);
  const o = lessOf(run), dear = !!run.pick && paysCommission(run.pick) && run.fund.gap >= SAME;
  const cap = run.limit ? limitOf(run.limit, run.amount) : 0, over = outgrows(run.amount, run.raise, cap, run.years), wait = sincePay(run.day, run.payday);
  const late = run.mode === 'sip' && (wait === 0 || wait > 7), badPlan = dear || run.pick === 'idcw';
  /** What, what was chosen, what comes of it, and the step to change it at when it is worth changing. */
  const rows: [string, string, string, Stage?][] = [
    ...(run.kyc ? [['KYC', ...KYC[run.kyc]] as [string, string, string]] : []),
    ['Where', run.place ? PLACES[run.place].label : '', run.place === 'seller' ? 'You’d be sold the regular plan.' : run.place === 'app' ? 'Check the foot of the page for “distributor”.' : 'Pick the direct plan yourself.'],
    ['Plan', planName(run.fund.name, run.pick ?? 'direct').slice(run.fund.name.length + 3), dear ? `About ${about(o.less)} less after ${yearsText(run.years)} than the direct plan. Look for “Direct” and “Growth”.` : run.pick === 'idcw' ? 'It pays your money out on the way. The one that says Growth keeps it in.' : 'No commission, and everything stays in.', badPlan ? 'plan' : undefined],
    ...(run.mode === 'once' ? [['Payment', `${rupees(run.amount)}, once`, 'The next one is up to you.'] as [string, string, string]] : [
      ['SIP date', `The ${nth(run.day)}`, wait === 0 ? 'The same day as your pay. If that’s late, it bounces.' : wait > 7 ? `${wait} days after payday. Sooner is safer.` : `${wait} ${wait === 1 ? 'day' : 'days'} after payday.`, late ? 'pay' : undefined] as [string, string, string, Stage?],
      ['Each year', run.raise ? `${run.raise}% more` : 'The same amount', run.raise && run.years > 1 ? `So ${rupees(run.amount)} a month is about ${about(raisedTo(run.amount, run.raise, Math.ceil(run.years) - 1))} in the last year. Choose “Not at all” if your pay may not grow.` : 'You can add more later.'] as [string, string, string],
      ['Mandate', `Up to ${rupees(cap)}`, over ? `Your raises go past it in year ${over}.` : run.raise ? 'Room for the raises you plan.' : 'Enough for the payment.', over ? 'pay' : undefined] as [string, string, string, Stage?],
    ]),
  ];
  const slips = [badPlan, late, run.mode === 'sip' && !!over].filter(Boolean).length;
  return (
    <>
      <Card tone="brass" className="nx-stack fo-verdict">
        <h2 id="sip-at" tabIndex={-1}>{slips === 0 ? 'You’ve been through all of it once' : slips === 1 ? 'You’ve been through it, and one thing is worth changing' : `You’ve been through it, and ${slips === 2 ? 'two' : 'three'} things are worth changing`}</h2>
        <dl className="fs-sum">{rows.map(([what, chosen, so, step]) => <div key={what}><dt>{what}</dt><dd><strong>{chosen}</strong><span>{so}</span>{step ? <Button size="sm" aria-label={`Change this: ${what}`} onClick={() => onGo(step)}>Change this</Button> : null}</dd></div>)}</dl>
        <div className="fo-next"><Button onClick={onBack}>Back a step</Button><Button onClick={onAgain}>Do it again</Button></div>
      </Card>
      <Card className="nx-stack">
        {goal ? <>
          <SectionHeader title={goal.track ? 'Back to your goal' : 'Follow the goal this is for'}
            sub={goal.track ? `You follow ${run.purpose}. Enter what it’s worth after each statement, and see if you’re on course.` : `When the first payment has gone through, follow ${run.purpose} here and see each month whether you’re on course.`} />
          <div className="fo-next"><ButtonLink variant="primary" href={pageHref('goals', `?goal=${goal.id}`)}>{goal.track ? 'Open your goal' : 'Follow this goal'}</ButtonLink>{run.fund.code ? <ButtonLink href={practiceFundHref(run.fund.code)}>Practise with this fund</ButtonLink> : null}</div>
        </> : run.purpose === 'My plan' ? <>
          <SectionHeader title="Keep the plan, and follow it" sub="Save your plan as a goal, and it can tell you each month whether you’re on course." />
          <div className="fo-next"><ButtonLink variant="primary" href={pageHref('invest')}>Back to your plan</ButtonLink>{run.fund.code ? <ButtonLink href={practiceFundHref(run.fund.code)}>Practise with this fund</ButtonLink> : null}</div>
        </> : <>
          <SectionHeader title="Give the SIP something to aim at" sub="A goal says how much a month, for how long and in what kind of fund. Then you can follow it here." />
          <div className="fo-next"><ButtonLink variant="primary" href={pageHref('goals')}>Plan for a goal</ButtonLink>{run.fund.code ? <ButtonLink href={practiceFundHref(run.fund.code)}>Practise with this fund</ButtonLink> : null}</div>
        </>}
        <p className="nx-note">Practice uses virtual money and the fund’s real unit values. To compare funds first, see <Link className="nx-text-link" href={run.fund.code ? fundHref({ code: run.fund.code, name: run.fund.name }) : pageHref('funds')}>{run.fund.code ? 'this fund’s page' : 'all funds'}</Link>.</p>
      </Card>
    </>
  );
}

/** What to have settled before real money goes in, ticked off and kept in this browser. */
export function Checks({ saved, update }: { saved: Saved; update: (change: (s: Saved) => Saved) => void }) {
  const id = useId(), saving = useSavingWorks();
  const toggle = (c: string) => update(s => ({ ...s, checks: s.checks.includes(c) ? s.checks.filter(x => x !== c) : [...s.checks, c] }));
  return (
    <Card id="before-real" aria-labelledby={`${id}-title`}>
      <SectionHeader id={`${id}-title`} title="Before you do it for real" sub={saving ? 'Kept in this browser. Nothing is sent to us or anyone else.' : 'Your browser isn’t saving, so ticks last until you leave.'}
        action={<span className="nx-note nx-num" role="status">{saved.checks.length} of {CHECKS.length} done</span>} />
      <ul className="fo-checks">
        {CHECKS.map(c => (
          <li key={c.id}>
            <input type="checkbox" id={`${id}-${c.id}`} checked={saved.checks.includes(c.id)} onChange={() => toggle(c.id)} aria-describedby={`${id}-${c.id}-how`} />
            <div><label htmlFor={`${id}-${c.id}`}>{c.title}</label><p id={`${id}-${c.id}-how`}>{c.how}</p></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
