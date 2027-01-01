'use client';
import { dayLabel } from '@/lib/calendar';
import { buys, firstDate, isLiquid, paysCommission, planName, pricing, statementBy, workingAfter, workingFrom, type When } from '@/lib/firstSip';
import { today } from '@/lib/goalTrack';
import { rulesOn, TEXT_DAY } from '@/lib/rules';
import { pct } from '@/lib/rulesWords';
import { fundKind } from '@/lib/tax';
import { Disclosure } from '../../ui/Disclosure';
import { Facts } from '../../ui/Stat';
import { navText, paise } from '../practice/money';
import { rupees } from '../plan/parts';
import { Ask, nth, Rehearsal, Step, useShut, type StepProps } from './parts';

export function FirstStep({ run, set, onNext, onBack }: StepProps) {
  const shut = useShut(), now = today(), liquid = isLiquid(run.fund.category), cut = liquid ? '1:30 pm' : '3 pm';
  const p = run.when && pricing(run.when, now, liquid, shut);
  const commission = !!run.pick && paysCommission(run.pick), nav = commission ? run.fund.regularNav ?? run.fund.nav : run.fund.nav, b = buys(run.amount, nav, TEXT_DAY);
  // Funds of funds, and those mostly abroad, have until 10 am the next working day.
  const late = /^FoF/.test(run.fund.category) || fundKind(run.fund.category, run.fund.name) === 'other';
  const day = (d: string) => dayLabel(d, now), order = workingFrom(now, shut);
  const whens: { id: When; label: string; about: string }[] = [
    { id: 'morning', label: `${day(order)}, 11 am`, about: 'The payment goes through at once' },
    { id: 'late', label: `${day(order)}, ${liquid ? '1:20 pm' : '2:50 pm'}`, about: `The payment reaches the fund at ${liquid ? '2 pm' : '3:20 pm'}` },
    { id: 'weekend', label: `${day(pricing('weekend', now, liquid, shut).sent)}, in the evening`, about: 'The payment goes through at once' },
  ];
  // Units by five working days after the request, a request on a closed day counting from the next open one.
  const by = p && workingAfter(workingFrom(p.sent, shut), 5, shut);
  return (
    <Step title="The first purchase" sub={`You press Pay. Which day’s price you get depends on when your money arrives.`} missing={run.when ? null : 'Choose when you pay.'} next="Next: the years after" onNext={onNext} onBack={onBack}>
      <Ask title={`When do you pay the first ${rupees(run.amount)}?`} options={whens} value={run.when} onChange={when => set({ when })}>
        {p && by ? <>
          <h4>You get the price of {day(p.navDay)}</h4>
          <p>{run.when === 'morning' ? `The order and the money were both in before ${cut}.` : run.when === 'late' ? `The order was in before ${cut}, but the money wasn’t. Both have to be.` : 'Fund houses don’t price purchases at a weekend. It waits for the next working day.'} {liquid
            ? 'Liquid funds are priced at the day before the money counts, and their cut-off is earlier.' : 'You don’t know the price when you pay. Nobody does: it’s worked out after the market closes.'}</p>
          <ol className="fo-times">
            <li><span className="nx-num">{day(p.sent)}</span><p>You pay {rupees(run.amount)}. A message says the order was received. That isn’t the purchase yet.</p></li>
            <li><span className="nx-num">{day(p.navDay)}</span><p>The day your price is from. The fund publishes it by {late ? '10 am the next working day, because it’s priced from other funds or markets abroad' : liquid ? '11 pm' : '11 pm that night'}. It’s called the net asset value, or NAV.</p></li>
            <li><span className="nx-num">By {day(by)}</span><p>Your units are in your name, and an email or SMS says how many. Five working days is the limit; it’s usually sooner.</p></li>
            <li><span className="nx-num">By {day(statementBy(p.navDay))}</span><p>The monthly statement of everything you hold under your PAN has to be sent.</p></li>
          </ol>
        </> : null}
      </Ask>
      {p ? (
        <section className="fs-ask fs-paper" aria-labelledby="sip-paper">
          <Rehearsal />
          <h3 id="sip-paper">The account statement</h3>
          <Facts items={[
            { label: 'Folio', value: '1234567 / 89, made up' }, { label: 'Scheme', value: planName(run.fund.name, run.pick ?? 'direct') }, { label: 'You paid', value: paise(run.amount) },
            { label: `Stamp duty, ${pct(rulesOn(TEXT_DAY).stampFund)}`, value: paise(b.stamp) }, { label: 'NAV', value: navText(nav) }, { label: 'Units', value: b.units.toLocaleString('en-IN', { minimumFractionDigits: 3 }) },
          ]} />
          <p className="nx-note">{run.fund.navDate ? `Worked out at the last ${commission && !run.fund.regularNav ? 'direct plan ' : ''}NAV we hold, from ${day(run.fund.navDate)}. Yours would be the one for ${day(p.navDay)}.` : 'The NAV is made up.'}</p>
          <div>
            <h4>Three things to check on yours</h4>
            <ul className="fo-list">
              <li>The scheme’s name says {commission ? 'Direct. This one doesn’t' : run.pick === 'idcw' ? 'Direct and Growth. This one says IDCW' : 'Direct and Growth'}.</li>
              <li>The amount, less stamp duty, divided by the NAV comes to the units.</li>
              <li>Your name, email, bank account and nominee are right.</li>
            </ul>
          </div>
        </section>
      ) : null}
      {run.mode === 'sip' ? <p>From then on it happens without you: the {nth(run.day)} of each month, or the next working day, at that day’s price. If you set the mandate up at the same time, the first could be {day(firstDate(run.day, now, shut).taken)}.</p> : null}
      <Disclosure summary="The consolidated account statement (CAS)">
        <p>One statement for all your funds and your demat account, found by your PAN. In a month with a purchase it’s sent by the 15th of the next, or by the 12th if you get it by email. There’s one every half-year too, in April and October.</p>
        <p>The half-yearly one shows, in rupees, what was paid to a distributor out of your funds. If you hold a regular plan, that’s where to see it.</p>
      </Disclosure>
    </Step>
  );
}
