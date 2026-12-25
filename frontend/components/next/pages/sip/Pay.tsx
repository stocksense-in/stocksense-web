'use client';
import { dayLabel } from '@/lib/calendar';
import { firstDate, limitOf, outgrows, raisedEnd, raisedTo, sincePay, type Limit, type Mode } from '@/lib/firstSip';
import { today } from '@/lib/goalTrack';
import { Disclosure } from '../../ui/Disclosure';
import { Select } from '../../ui/Field';
import { rupees, yearsText } from '../plan/parts';
import { about, Ask, nth, Rehearsal, Step, useShut, type StepProps } from './parts';

const MODES: { id: Mode; label: string; about: string }[] = [
  { id: 'sip', label: 'SIP', about: 'The same amount every month, taken on its own' }, { id: 'once', label: 'One-time', about: 'One purchase now. The next is up to you' },
];
const LIMITS: { id: Limit; label: string }[] = [{ id: 'exact', label: 'Exactly the instalment' }, { id: 'double', label: 'Twice the instalment' }, { id: 'lakh', label: 'The large figure the form suggests' }];
const DATES = Array.from({ length: 28 }, (_, i) => ({ id: String(i + 1), label: `The ${nth(i + 1)}` }));
const PAYDAYS = [{ id: '0', label: 'The last day of the month' }, ...DATES];
const RAISES = [{ id: '0', label: 'Not at all' }, { id: '5', label: '5% more each year' }, { id: '10', label: '10% more each year' }];

export function PayStep({ run, set, onNext, onBack }: StepProps) {
  const shut = useShut(), now = today();
  const { mode, limit, amount, years, day, payday, raise } = run;
  const wait = sincePay(day, payday), first = firstDate(day, now, shut);
  const cap = limit ? limitOf(limit, amount) : 0, over = outgrows(amount, raise, cap, years);
  const flat = raisedEnd(amount, 0, years, run.fund.rate).value, raised = raisedEnd(amount, raise, years, run.fund.rate).value;
  return (
    <Step title="Set up the payment" sub={`${rupees(amount)}, into the plan you picked.`} next="Next: the first purchase" onNext={onNext} onBack={onBack}
      missing={!mode ? 'Choose SIP or one-time.' : mode === 'sip' && !limit ? 'Choose the mandate’s upper limit.' : null}>
      <Rehearsal />
      <Ask title="How will you pay?" options={MODES} value={mode} onChange={m => set({ mode: m })}>
        {mode === 'once' ? <>
          <h4>One day’s price decides the whole purchase</h4>
          <p>You pay by UPI or net banking, and no mandate is needed. Nothing happens next month unless you do it again.</p>
          <p>That suits money you already have. For {rupees(amount)} a month over {yearsText(years)}, it’s {years * 12} payments to remember, and the easiest ones to skip are in a fall.</p>
        </> : mode === 'sip' ? <>
          <h4>It buys on its own, at whatever the price is that day</h4>
          <p>More units when the price is low, fewer when it’s high. It doesn’t protect you from a loss. What it takes away is the monthly decision, and you can stop it any time.</p>
        </> : null}
      </Ask>
      {mode === 'sip' ? <>
        <section className="fs-ask">
          <h3>On which day of the month?</h3>
          <div className="fs-two">
            <Select label="I’m paid on" options={PAYDAYS} value={String(payday)} onChange={v => set({ payday: Number(v) })} />
            <Select label="Take the SIP on" options={DATES} value={String(day)} onChange={v => set({ day: Number(v) })} />
          </div>
          <div className="fs-follows" aria-live="polite">
            <h4>{wait === 0 ? 'The same day as your pay: a day late, and it fails' : wait <= 7 ? `${wait} ${wait === 1 ? 'day' : 'days'} after payday: the money is still there` : wait <= 15 ? `${wait} days after payday: rent and bills come first` : `${wait} days after payday: most of the month’s spending comes first`}</h4>
            <p>{wait === 0 ? 'Pay can arrive late in the day, or a day late. A few days after it is safer.' : wait <= 7 ? 'Choose the date for the money being there, not for the market. Nobody knows which day of the month will be cheap.' : 'A failed payment buys nothing, and your bank may charge for it. An earlier date takes the money before it’s spent.'}</p>
            <p>If you set it up today, the first one could be {dayLabel(first.taken, now)}.{first.taken === first.asked ? '' : ` The ${nth(day)} isn’t a working day, so it moves to the next one.`} The mandate has to be registered first. One fund house allows 3 working days for that online, and 21 days on paper.</p>
          </div>
        </section>
        <Ask title="The bank mandate’s upper limit" sub="A mandate is your permission for the bank to pay. The form asks for the most it may take each time." value={limit} onChange={l => set({ limit: l })}
          options={LIMITS.map(l => ({ id: l.id, label: l.label, about: rupees(limitOf(l.id, amount)) }))}>
          {limit ? <>
            <h4>{over ? `Room for ${rupees(cap)}, which year ${over} goes past` : raise ? `Room for every raise you plan` : `Up to ${rupees(cap)} at a time, and only when an instalment is due`}</h4>
            <p>It’s a ceiling, not a payment. You’re still charged {rupees(amount)} until you change the SIP.</p>
            {over ? <p>In year {over} the raised instalment would be {rupees(raisedTo(amount, raise, over - 1))}. A raise above the limit is turned down, and the SIP carries on at the old amount. You’d have to set up a new mandate.</p>
              : limit === 'exact' ? <p>With no raise it’s enough. The day you want to put in more, you’ll need a new mandate.</p>
                : limit === 'lakh' ? <p>Nothing extra is taken, but you’ve allowed more than you need. You can type a smaller figure over the one suggested.</p>
                  : <p>Enough for years of raises, without allowing more than you’d ever expect.</p>}
          </> : null}
        </Ask>
        <section className="fs-ask">
          <Select label="Raise it each year by" options={RAISES} value={String(raise)} onChange={v => set({ raise: Number(v) })}
            hint={raise ? `After ${yearsText(years)}, about ${about(raised)} instead of ${about(flat)}, if it grows as assumed. You’d put in more, too.` : `After ${yearsText(years)}, about ${about(flat)}, if it grows as assumed.`} />
        </section>
      </> : null}
      <Disclosure summary="UPI or bank mandate?">
        <p>A UPI mandate (AutoPay) is set up in your UPI app with your PIN. For mutual funds it can take up to ₹1,00,000 at a time without asking again. You get a notice at least 24 hours before each payment, and can pause or cancel in the app.</p>
        <p>A bank mandate (NACH) is set up online with your bank or on a signed form, and can allow more. Banks’ own limits differ, and we couldn’t confirm the highest one allowed.</p>
      </Disclosure>
      <Disclosure summary="The smallest SIP">
        <p>Each fund sets its own. AMFI says it can be as low as ₹250 to ₹500 a month. We don’t hold the figure for each fund, so look on its page before you decide on many small ones.</p>
      </Disclosure>
    </Step>
  );
}
