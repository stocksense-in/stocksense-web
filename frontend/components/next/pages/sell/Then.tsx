'use client';
import { useState } from 'react';
import { fmtDate } from '@/lib/dates';
import { holdingKey, ownerOf, setAside } from '@/lib/goalBook';
import { asToday } from '@/lib/money';
import { RULES, useMoney } from '@/lib/moneyStore';
import { pageHref } from '@/lib/nav';
import { placeMoney, type Why } from '@/lib/sell';
import { rulesOfYear } from '@/lib/rules';
import { yearOf } from '@/lib/tax';
import { Button, ButtonLink } from '../../ui/Button';
import { Link } from '../../ui/Link';
import { Facts } from '../../ui/Stat';
import { goalName } from '../money/parts';
import { keep as planNext } from '../invest/form';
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
  // Their amounts are the ones on Your money (lib/money.ts). Nothing is asked for again or kept here.
  const { goals, month, now, day } = useMoney(), h = useHolding(s.what);
  const own = h ? ownerOf(goals, holdingKey(h)) : null, fund = goals.find(g => g.kind === 'emergency') ?? null;
  // Money that belongs to a goal stays that goal's: it doesn't fill the emergency fund.
  const has = fund ? setAside(fund) : 0, lacks = fund && !own ? Math.max(0, asToday(fund, day, RULES).target - has) : 0;
  const keep = leastKept(bills), p = placeMoney(keep, s.why === 'need' ? s.need : null, lacks);
  const others = goals.filter(g => g.kind !== 'emergency' && g.id !== own?.id);
  const [sure, setSure] = useState(false);
  return (
    <Step title="What the money is for" sub={`About ${rs(keep)} after tax, from ${many(s.what, qtyOf(s))} of ${s.what.name}.`} next="Done" onNext={() => setSure(true)} onBack={onBack}>
      {s.why ? <p className="fo-say">{FOR[s.why]}</p> : null}
      {p.need >= 1 || p.fund >= 1 ? (
        <Facts items={[
          { label: 'What you’d keep', value: rs(keep) },
          ...(p.need >= 1 ? [{ label: s.by ? `What you need by ${fmtDate(s.by)}` : 'What you need', value: rs(p.need) }] : []),
          ...(p.fund >= 1 ? [{ label: p.fund < lacks - 1 ? `Your emergency fund, which lacks ${rs(lacks)}` : 'What your emergency fund lacks', value: rs(p.fund) }] : []),
          { label: own ? `Left for ${goalName(own)}` : 'Left to find a place for', value: <strong>{rs(p.rest)}</strong> },
        ]} />
      ) : null}
      <ol className="fo-list">
        {tax >= 1 ? <li><strong>Set {rs(tax)} aside for tax.</strong> Keep it in savings until you file your income tax return (ITR) for {yearOf(ask.today).label}, after the year ends in March. Part of it is due sooner if your tax for the year, beyond what is taken from your salary, comes to {rs(rulesOfYear(ask.today).advanceFrom)} or more.</li> : null}
        {s.why === 'need' && s.by ? <li><strong>Keep {p.need >= 1 ? rs(p.need) : 'what you need'} in savings until {fmtDate(s.by)}.</strong> Money with a date close by has no time to recover from a fall.</li> : null}
        {fund && !own ? <li><strong>Pay off dearer debt first.</strong> A card or a personal loan usually costs more than money invested can be counted on to earn.</li>
          : <li><strong>Check for dearer debt{own ? '' : ' and an emergency fund'} first.</strong> A card or a personal loan usually costs more than money invested can be counted on to earn.{own ? '' : ' Six months of what you spend, in savings, means a bad month doesn’t force another sale.'}</li>}
        {own ? <li><strong>It belongs to your goal, {goalName(own)}.</strong> If you still want to reach it, the money needs a new place for the same date. The goal goes on counting it until you bring What I own up to date. <Link className="nx-text-link" href={`/goals?goal=${own.id}`}>Open the goal</Link></li> : null}
        <li><strong>Split what you’ll invest again.</strong> The plan shows how much goes into shares, bonds and gold for the time you have. <Link className="nx-text-link" href={pageHref('invest')} onClick={() => { if (p.rest >= 100) planNext({ mode: 'once', amount: Math.floor(p.rest), view: 'ask', step: 1 }); }}>Plan where it goes</Link></li>
        {goals.length ? <li><strong>See it beside the rest of your money.</strong> {now.rest !== null && now.rest >= 1 && !own ? `Your money has ${rs(now.rest)} in no goal. If this holding is part of that, leave it as it is, or it would count twice. ` : ''}{month.short > 0 && others.length ? `Your goals ask for ${rs(month.short)} a month more than you can put away, and an amount put into one of them lowers what it asks for. ` : ''}<Link className="nx-text-link" href={pageHref('goals')}>Open Your money</Link></li> : null}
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
