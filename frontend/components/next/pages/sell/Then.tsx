'use client';
import { useState } from 'react';
import { fmtDate } from '@/lib/dates';
import { holdingKey, ownerOf } from '@/lib/goalTrack';
import { useGoals } from '@/lib/goalsStore';
import { pageHref } from '@/lib/nav';
import type { Why } from '@/lib/sell';
import { yearOf } from '@/lib/tax';
import { Button, ButtonLink } from '../../ui/Button';
import { Link } from '../../ui/Link';
import { Step } from '../sip/parts';
import { rs } from '../tax/parts';
import { billsFor, leastKept, many, qtyOf, useAsk, useHolding, type SellStep } from './parts';

const FOR: Record<Why, string> = {
  need: 'Move what you need to your bank account as soon as it arrives, so that it isn’t put into something else on the way.',
  gone: 'Write down what changed. It is worth more than the money: next time you’ll know what to look for before you buy.',
  big: 'The point was to spread it, so decide where it goes before you sell. With no plan, it can end up back in the share it came from.',
  fell: 'There is no hurry to “win it back”. That is a reason to take your time over the next choice, not to take a bigger risk.',
  rose: 'A gain that stays in your broker’s account is easy to spend on the next idea. Decide now what it is for.',
  said: 'If nothing you could check has changed, it is fine to have come this far and not sell. If something has, you now have your own reason.',
};

/** After the sale: the tax, then what the money is for. */
export function ThenStep({ s, onBack, onAgain }: SellStep) {
  const ask = useAsk(s, true)(qtyOf(s)), bills = billsFor(ask), tax = !bills ? 0 : bills.one ? bills.one.tax : Math.max(bills.two.short.tax, bills.two.long.tax);
  const h = useHolding(s.what), { state: goals } = useGoals(), goal = h && goals ? ownerOf(goals.goals, holdingKey(h)) : goals?.goals.find(g => g.track) ?? null;
  const mine = !!h && !!goal?.track?.holds.includes(holdingKey(h));
  const [sure, setSure] = useState(false);
  return (
    <Step title="What the money is for" sub={`About ${rs(leastKept(bills))} after tax, from ${many(s.what, qtyOf(s))} of ${s.what.name}.`} next="Done" onNext={() => setSure(true)} onBack={onBack}>
      {s.why ? <p className="fo-say">{FOR[s.why]}</p> : null}
      <ol className="fo-list">
        {tax >= 1 ? <li><strong>Set {rs(tax)} aside for tax.</strong> Keep it in savings until you file your return for {yearOf(ask.today).label}, or until the next advance-tax date if your tax for the year is ₹10,000 or more.</li> : null}
        {s.why === 'need' && s.by ? <li><strong>Keep the rest in savings until {fmtDate(s.by)}.</strong> Money with a date close by has no time to recover from a fall.</li> : null}
        <li><strong>Check for dearer debt and a reserve first.</strong> Paying off a card or a loan is a sure saving. Three to six months of costs in savings means the next bad month doesn’t force another sale.</li>
        {goal ? <li><strong>{mine ? `It belongs to your goal, ${goal.name}.` : `You are following a goal, ${goal.name}.`}</strong> {mine ? 'If you still want to reach it, the money needs a new place for the same date.' : 'See whether part of this moves it forward.'} <Link className="nx-text-link" href={`/goals?goal=${goal.id}`}>Open the goal</Link></li> : null}
        <li><strong>Split what you’ll invest again.</strong> The plan shows how much goes into shares, bonds and gold for the time you have. <Link className="nx-text-link" href={pageHref('invest')}>Plan where it goes</Link></li>
        <li><strong>After the real sale, bring What I own up to date.</strong> Your check-up and goals count from it. <Link className="nx-text-link" href={pageHref('checkup')}>Open What I own</Link></li>
      </ol>
      <p className="nx-prose">Nothing has been sold. To do it for real, open your broker’s or fund house’s own app yourself. To leave everything as it is, close this page.</p>
      {sure ? (
        <div className="fs-follows" role="status">
          <p>That is all of it. This stays in your browser, so you can come back to it, or clear it.</p>
          <div className="nx-row nx-wrap"><Button onClick={onAgain}>Clear it and start again</Button>{s.what.symbol ? <ButtonLink href={pageHref('checkup')} variant="quiet">Go to What I own</ButtonLink> : null}</div>
        </div>
      ) : null}
    </Step>
  );
}
