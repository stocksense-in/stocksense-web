'use client';
// Looking after a goal over the years: what a big fall asks for (usually nothing), putting the mix right with new money
// first, moving out of shares in parts, and the last year. The sums are in lib/goalMix.ts and lib/goalTrack.ts.
import Link from 'next/link';
import { LAST_MONTHS, addMonths, monthsBetween, nextLook, timeLeft, type Course, type Fall, type Glide, type Options } from '@/lib/goalTrack';
import type { MoveOut, Right, SaleCost } from '@/lib/goalMix';
import { bondTax } from '@/lib/goalMix';
import { PATHS } from '@/lib/nav';
import { rulesOfYear, rulesOn, TEXT_DAY } from '@/lib/rules';
import { DEFAULT_SLAB } from '@/lib/tax';
import { rupees } from '../plan/parts';
import { monthOf, nice, type Followed } from './FollowSheets';

/** What the page has worked out about the shares part, for the notes below. `known` is false when it goes by the plan. */
export interface SharesNow { shares: number; known: boolean }
export interface Moving { plan: MoveOut; on: string; to: number; cost: SaleCost | null; twoYears: boolean }
type Money = (v: number) => string;

/** After a big fall. With time left nothing has to be done; close to the date there is a real choice, and it says so. */
export function AfterFall({ g, f, mix, now, left, later, held, about }: { g: Followed; f: Fall; mix: Glide; now: string; left: number; later: Options['later'] | undefined; held: SharesNow | null; about: Money }) {
  const t = g.track, soon = mix.next !== null && monthsBetween(now, mix.next.on) <= 12, out = mix.now.equity === 0;
  const less = <>That is about {about(f.lost)} less than there would have been{f.since ? `, counting from ${nice(f.since)}` : ' had returns been as planned'}.</>;
  if (!soon && !out) {
    const look = nextLook(t);
    return (
      <section>
        <h3>{f.since ? 'After a fall like this' : 'After a poor stretch like this'}</h3>
        <p>{less} The money isn’t needed for {timeLeft(left)}, so nothing has to be done today.</p>
        <ul className="pl-bullets gf-notes">
          {t.sip > 0 ? <li><strong>Keep the {rupees(t.sip)} a month going.</strong> The same rupees buy more units while prices are low.</li> : null}
          <li><strong>Selling now makes the loss final.</strong> You’d then have to guess when to come back.</li>
          <li><strong>The gap can wait</strong> {look > now ? `for your yearly look in ${monthOf(look)}` : 'a few months'}. One fall says little about {timeLeft(left)}.</li>
        </ul>
        <p className="nx-note"><Link className="nx-text-link" href={PATHS.crash}>Live through a real fall</Link>, one decision at a time, to see how these choices turned out.</p>
      </section>
    );
  }
  return (
    <section>
      <h3>{f.since ? 'A fall' : 'A poor stretch'} this close to the date</h3>
      <p>{less} This is the hard one: the plan {out ? 'has this money out of shares by now' : `has a step out of shares on ${nice(mix.next!.on)}`}, so keeping to it means selling low.</p>
      <ul className="pl-bullets gf-notes">
        <li><strong>Keep to the plan, in parts.</strong> What you’ve moved can’t fall again. It won’t come back up with shares either.</li>
        <li><strong>If the date can move,</strong> more time is what helps after a fall.{later ? ` ${timeLeft(later.months)[0].toUpperCase()}${timeLeft(later.months).slice(1)} more closes the gap at planned returns.` : ''}</li>
        <li><strong>Same date, and staying in shares,</strong> is a bet on the next {timeLeft(left)}.{held && held.shares > 0 ? ` Another fall of a third would take about ${about(held.shares / 3)}.` : ''}</li>
      </ul>
    </section>
  );
}

function Cost({ cost, amount, twoYears, about }: { cost: SaleCost; amount: number; twoYears: boolean; about: Money }) {
  const TAX = rulesOn(TEXT_DAY);
  const tax = cost.gain < 1 ? 'This goal has no gain in it just now, so there is little or nothing to tax.'
    : cost.tax < 1 ? `Probably no tax: the gain is under the ${rupees(TAX.exempt)} a year that is tax-free. Other gains on shares count towards it too.`
      : `Up to about ${about(cost.tax)}, if all of the goal’s gain is in what you sell and you have no other gains.${twoYears ? ` The parts fall in two tax years, so ${rupees(TAX.exempt)} is tax-free twice.` : ''}`;
  return (
    <dl className="gf-why">
      <div><dt>Tax on moving {about(amount)}</dt><dd>{tax} Switching between funds of one fund house counts as selling.</dd></div>
      <div><dt>Exit load</dt><dd>{cost.young >= 1 ? `Many share funds take 1% of units under a year old: up to about ${about(cost.load)} here.` : 'Usually none here: your oldest units are sold first, and many share funds charge only on those under a year old.'} Your fund’s page says what it takes.</dd></div>
    </dl>
  );
}

/** A step out of shares: new money first, then the rest in dated parts, and what that could cost. */
export function MovingOut({ m, held, sip, now, about, spent }: { m: Moving; /** The money is spent over years after the date, not on it. */ spent?: boolean; held: SharesNow; sip: number; now: string; about: Money }) {
  const { plan } = m, n = plan.parts.length;
  return (
    <section>
      <h3>{plan.late ? 'Moving out of shares' : `Before the step on ${nice(m.on)}`}</h3>
      <p>{plan.late ? `The plan has none of this in shares from ${nice(m.on)}. ` : `The plan then has ${m.to > 0 ? `${Math.round(m.to * 100)}%` : 'none'} of this in shares. `}
        {held.known ? `You have about ${about(held.shares)} there.` : `If you haven’t moved any yet, about ${about(held.shares)} is there, going by the plan. Enter the real figure with your next update.`}
        {plan.late ? ` Another fall of a third would take about ${about(held.shares / 3)}.` : ''}</p>
      {spent && m.to === 0 ? <p>You won’t spend all of this on the date, though. Before you move the last of it, read “How long could it last?” below: part of it could stay in shares.</p> : null}
      <ol className="pl-steps gf-notes">
        {sip > 0 ? <li><strong>New money first.</strong> Put {plan.late ? 'each month’s' : 'all of each month’s'} {rupees(sip)} into bonds from now{plan.late ? '' : ', so you don’t buy what you’d soon sell'}.</li> : null}
        {n ? (
          <li><strong>{n > 1 ? `Move the rest in ${n} parts.` : 'Move the rest.'}</strong> {n > 1 ? 'Then no single day’s price decides it.' : ''}
            <ul className="nx-list gf-parts">{plan.parts.map(p => <li key={p.after}><span>{nice(addMonths(now, p.after))}</span><strong className="nx-num">{about(p.amount)}</strong></li>)}</ul></li>
        ) : <li><strong>That is enough.</strong> Nothing has to be sold.</li>}
      </ol>
      {m.cost ? <Cost cost={m.cost} amount={plan.total} twoYears={m.twoYears} about={about} /> : null}
    </section>
  );
}

/** A mix that has moved away from the plan. */
export function PuttingRight({ r, held, equity, value, sip, left, cost, about }: { r: Right; held: SharesNow; equity: number; value: number; sip: number; left: number; cost: SaleCost | null; about: Money }) {
  const to = r.over ? 'bonds' : 'shares';
  return (
    <section>
      <h3>Putting the mix right</h3>
      <p>{held.known ? 'You hold' : 'If you haven’t moved any yet, you hold'} about {Math.round((held.shares / value) * 100)}% in shares, and the plan has {Math.round(equity * 100)}%. That is about {about(r.off)} too {r.over ? 'much' : 'little'}.{held.known ? '' : ' Enter the real figure with your next update.'}</p>
      {r.months !== null ? (
        <p><strong>New money can do it.</strong> Put all of each month’s {rupees(sip)} into {to} for about {timeLeft(r.months)}, then go back to the plan’s split. Nothing is sold, so there’s no tax and no exit load.</p>
      ) : (
        <p>{sip > 0 ? <><strong>New money first.</strong> With all of each month’s {rupees(sip)} going into {to}, about {about(r.rest)} would still be left after a year.</> : 'No new money is going in, so only moving some would change it.'} {r.over ? 'Moving that has a cost:' : 'Moving it from bonds has a cost: gains on bond funds are taxed as income.'}</p>
      )}
      {!r.over ? <p className="nx-note">This buys more shares, often after they fell. That suits money you won’t need for {timeLeft(left)}.</p> : null}
      {cost ? <Cost cost={cost} amount={r.rest} twoYears={false} about={about} /> : null}
    </section>
  );
}

/** What to settle before the money is needed. */
export function LastYear({ g, c, about }: { g: Followed; c: Course; about: Money }) {
  if (g.kind === 'emergency' || c.state === 'past' || c.monthsLeft > LAST_MONTHS) return null;
  const t = g.track, paid = c.put + t.sip * Math.ceil(c.monthsLeft - 1), gain = c.finish - paid, slab = DEFAULT_SLAB / 100;
  return (
    <section>
      <h3>The last year</h3>
      <ul className="pl-bullets gf-notes">
        <li><strong>Leave time to take it out.</strong> Money from a fund takes a few working days to reach your bank. Selling about two weeks before {nice(t.by)} leaves room for a holiday or a mistake.</li>
        {gain >= 1000 ? <li><strong>Keep some for tax.</strong> Gains on bond funds are taxed as income. If all of a gain of about {about(gain)} came from them, that is up to about {about(bondTax(c.finish, paid, slab, rulesOfYear(t.by).cess))} at the {DEFAULT_SLAB}% rate, and less at lower ones. The figures above leave it out.</li> : null}
      </ul>
    </section>
  );
}
