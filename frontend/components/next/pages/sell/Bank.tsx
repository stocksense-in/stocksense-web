'use client';
import { useState } from 'react';
import { lessonHref } from '@/lib/addresses';
import { fmtDate } from '@/lib/dates';
import { groupIndian, parseAmount } from '@/lib/inr';
import { acrossYears, MAX_LOAD, moneyDays, openDays, type Bill, type Saved } from '@/lib/sell';
import { BUDGET_HREF } from '@/lib/budget';
import { rulesNote } from '@/lib/budgetSays';
import { rulesOfYear, rulesOn } from '@/lib/rules';
import { count, dueDays } from '@/lib/rulesWords';
import { taxSumWords } from '@/lib/saleSum';
import { yearOf } from '@/lib/tax';
import { useSlab } from '@/lib/taxStore';
import { Disclosure } from '../../ui/Disclosure';
import { Input } from '../../ui/Field';
import { Link } from '../../ui/Link';
import { Facts } from '../../ui/Stat';
import { ErrorState } from '../../ui/State';
import { Gain } from '../practice/money';
import { Ask, Step, useShut } from '../sip/parts';
import { LotTable, LowIncome, Rates, rs, SlabSelect } from '../tax/parts';
import { abroad, billsFor, many, qtyOf, stepOf, useAsk, type SellStep } from './parts';

const span = (a: number, b: number) => (Math.round(a) === Math.round(b) ? rs(a) : `${rs(Math.min(a, b))} to ${rs(Math.max(a, b))}`);

export function BankStep({ s, set, onNext, onBack }: SellStep) {
  const w = s.what, qty = qtyOf(s), ask = useAsk(s, true)(qty), bills = billsFor(ask);
  const [slab, setSlab] = useSlab();
  const shut = useShut(), today = ask.today, open = openDays(shut), m = moneyDays(today, w.kind, open, abroad(w));
  const fund = w.kind === 'fund';
  if (!bills) return <Step title="What reaches your bank" next="Next" missing="Something in the purchases doesn’t add up." onNext={onNext} onBack={onBack}><ErrorState title="We couldn’t work this out">Go back to the first step and check the purchases.</ErrorState></Step>;
  const b = bills.one ?? bills.two.short, other = bills.two?.long ?? null;
  const both = (f: (x: Bill) => number) => (other ? span(f(b), f(other)) : rs(f(b)));
  const loss = b.gain < 0, split = bills.one ? acrossYears(ask, stepOf(w)) : null;

  return (
    <Step title="What reaches your bank" sub={`Selling ${many(w, qty)} of ${w.name} at ${rs2(w.price)} each. An estimate, at this price.`} next="Next: the order" onNext={onNext} onBack={onBack}>
      <section className="nx-stack">
        <p className="tx-keep">After tax you’d keep about <strong className="nx-num">{both(x => x.keep)}</strong></p>
        <Facts items={[
          { label: 'Worth at this price', value: rs(b.value) },
          ...(b.charges >= 0.5 ? [{ label: fund ? 'STT, a small tax on the sale itself' : 'Charges', value: `−\u2060${rs(b.charges)}` }] : []),
          ...(b.load || other?.load ? [{ label: 'Exit load', value: `−\u2060${both(x => x.load)}` }] : []),
          { label: 'Paid into your bank', value: <strong>{both(x => x.got)}</strong> },
          { label: 'Made or lost, for tax', value: <Gain value={b.gain} /> },
          { label: 'Tax this sale would add', value: both(x => x.tax) },
        ]} />
        <p className="nx-note">{b.tax >= 1 || (other?.tax ?? 0) >= 1 ? 'Nobody takes the tax at the sale. The whole amount reaches you, and the tax is yours to pay later, so set it aside.' : 'There is no tax to set aside for this sale, as far as we can tell.'}{fund ? '' : ` Charges are government and exchange charges, and ${rs2(rulesOn(today).dp)} for taking shares out of your demat account. Your broker may add its own.`}</p>
        {other ? <p>{Math.round(other.tax) === Math.round(b.tax) ? 'You didn’t give the day you bought it. It makes no difference to the tax here.' : `You didn’t give the day you bought it, so this covers both cases. The tax is ${rs(other.tax)} if you’ve held it long enough to count as long-term, and ${rs(b.tax)} if not.`}</p> : null}
        {ask.kind === 'equity' && (b.tax >= 1 || (other?.tax ?? 0) >= 1) ? <LowIncome /> : null}
      </section>

      {ask.kind !== 'equity' ? <SlabSelect value={slab} onChange={setSlab} day={today} /> : null}
      {fund ? <ExitLoad load={s.load} set={set} /> : null}

      <section className="fs-ask">
        <h3>When the money comes</h3>
        <ol className="fo-times">
          <li><span>{fmtDate(m.sold)}</span><p>{fund ? 'You ask for it before 3 pm, and get that day’s value.' : 'You sell.'}</p></li>
          {m.broker ? <li><span>{fmtDate(m.broker)}</span><p>The money reaches your account with the broker. It may say “unsettled” until then.</p></li> : null}
          <li><span>{fund ? 'By ' : ''}{fmtDate(m.bank)}</span><p>{fund ? `It is in your bank. The fund has up to ${abroad(w) ? 'five' : 'three'} working days, and owes you interest if it is later.` : 'It can be in your bank, if you ask the broker to send it. If you leave it there, the broker must send it back at least once a quarter.'}</p></li>
        </ol>
        {s.by && s.by >= today && s.by < m.bank ? <p className="nx-note">You need it by {fmtDate(s.by)}, which is sooner than that.</p> : null}
      </section>

      <section className="fs-ask">
        <h3>How the tax comes about</h3>
        <p>{taxSumWords(b.parts, b.charges - b.parts.reduce((s, x) => s + x.fees, 0) + b.load)}</p>
        {bills.one ? <LotTable caption="Tax by purchase, the oldest first" rows={b.parts.map((x, i) => ({ ...x, key: String(i) }))} /> : null}
        {b.exempt.used >= 1 || other?.exempt.used ? <p>{both(x => x.exempt.used)} of this gain is inside the yearly tax-free part. Each financial year, the first {rs(rulesOfYear(today).exempt)} of long-term gains on shares and share funds is free.{bills.one ? ` After this, ${rs(b.exempt.left)} of this year’s would be left.` : ''}</p> : null}
        {loss || b.carry >= 1 ? <p>{b.sale.tax <= -1 ? `The loss lowers the tax on your other gains this year by about ${rs(-b.sale.tax)}. ` : ''}{b.carry >= 1 ? `${rs(b.carry)} of loss is left over. It can be set against gains in the next ${count(rulesOfYear(today).carryYears)} years, if you file your income tax return (ITR) on time. It isn’t paid back to you. A long-term loss counts only against long-term gains.` : ''}</p> : null}
        {b.offset >= 1 ? <p>The other losses you typed lower this tax by about {rs(b.offset)}.</p> : null}
        <Others others={s.others} set={set} year={yearOf(today).label} months={rulesOn(today).months.equity} />
        {b.sale.waits.length || split ? (
          <div className="tx-wait">
            {b.sale.waits.slice(0, 1).map(x => <p key={x.from}>From <strong>{fmtDate(x.from)}</strong>, {many(w, x.qty)} of these would count as long-term. At this price, selling then would mean about {rs(x.saving)} less tax. A fall of {x.fall < 1 ? 'under 1' : `about ${x.fall.toFixed(x.fall < 10 ? 1 : 0)}`}% by then would cost as much.</p>)}
            {split ? <p>A new tax year starts on <strong>{fmtDate(split.from)}</strong>, with its own tax-free part. {split.now > 0 ? `${many(w, split.now)} now and ${many(w, split.later)} then` : 'Selling all of it then'} would mean about {rs(split.saving)} less, at this price{rulesOn(split.from) === rulesOn(today) ? ' and by this year’s rules' : ''}. A fall of {split.fall < 1 ? 'under 1' : `about ${split.fall.toFixed(split.fall < 10 ? 1 : 0)}`}% in what waits would cost as much.</p> : null}
            <p><strong>Waiting has its own risk,</strong> and prices often move more than that. Tax is one cost among several, not a reason by itself.</p>
          </div>
        ) : null}
        <Disclosure summary="The rules, and what we can’t know">
          <div className="nx-stack nx-prose">
            <p>{rulesNote(today)} <Link className="nx-text-link" href={BUDGET_HREF}>What a Budget can change</Link></p>
            <Rates parts={b.parts} slab={slab} day={today} load />
            <p><strong>If your tax for the year comes to {rs(rulesOfYear(today).advanceFrom)} or more,</strong> beyond what is taken from your salary, it is paid in parts during the year, by {dueDays(rulesOfYear(today).advanceBy)}. Tax on a sale goes into the parts still to come.</p>
            <p>We can’t see your other sales, your income or your return. <Link className="nx-text-link" href={lessonHref('taxes')}>The lesson on taxes</Link> explains each part. For a large sale, ask a tax adviser.</p>
          </div>
        </Disclosure>
      </section>
    </Step>
  );
}

const rs2 = (v: number) => `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: v % 1 ? 2 : 0 })}`;

type LoadKind = 'unknown' | 'none' | 'some';
function ExitLoad({ load, set }: { load: Saved['load']; set: SellStep['set'] }) {
  const known = load && load !== 'none' ? load : null;
  const [pct, setPct] = useState(known ? String(known.pct) : '1'), [days, setDays] = useState(known ? String(known.days) : '365');
  const kind: LoadKind = load === 'none' ? 'none' : known ? 'some' : 'unknown';
  const read = (p: string, d: string) => { const a = Number(p), n = Number(d); return a >= 0 && a <= MAX_LOAD && p.trim() && Number.isInteger(n) && n >= 1 && n <= 3650 ? { pct: a, days: n } : null; };
  const save = (p: string, d: string) => { const v = read(p, d); if (v) set({ load: v }); };
  return (
    <Ask<LoadKind> title="Does the fund have an exit load?" sub="A charge for leaving early, taken from what you get. We don’t have it on file. Look for “exit load” on the fund house’s page for this fund, or in its factsheet."
      value={kind} onChange={k => set({ load: k === 'none' ? 'none' : k === 'unknown' ? null : read(pct, days) ?? { pct: 1, days: 365 } })}
      options={[{ id: 'unknown', label: 'I don’t know yet' }, { id: 'none', label: 'No' }, { id: 'some', label: 'Yes' }]}>
      {kind === 'some' ? (
        <>
          <div className="fs-two">
            <Input label="How much, in %" inputMode="decimal" maxLength={5} value={pct} onChange={e => { setPct(e.target.value); save(e.target.value, days); }} error={read(pct, '1') ? null : `Between 0 and ${MAX_LOAD}.`} />
            <Input label="On units held for less than, in days" inputMode="numeric" maxLength={4} value={days} onChange={e => { setDays(e.target.value); save(pct, e.target.value); }} error={read('1', days) ? null : 'A whole number of days.'} />
          </div>
          <p>It is counted above, only on the purchases younger than that. Some funds let you take out a part without it: the same page says.</p>
        </>
      ) : kind === 'unknown' ? <p>It isn’t counted above, so you may get less. A fund can charge at most {MAX_LOAD}%, usually only on units held for a short time.</p> : null}
    </Ask>
  );
}

const signed = (v: number) => (v ? `${v < 0 ? '-' : ''}${groupIndian(Math.abs(v))}` : '');
const parse = (t: string): number | null => { const x = t.trim(); if (!x) return 0; const minus = /^[-−–]/.test(x), v = parseAmount(x.replace(/^[-−–]\s*/, '')); return v === null ? null : minus ? -v : v; };
/** Gains and losses already made this year: they share the tax-free part, and losses lower the tax. */
function Others({ others, set, year, months }: { others: Saved['others']; set: SellStep['set']; year: string; months: number }) {
  const [short, setShort] = useState(signed(others.short)), [long, setLong] = useState(signed(others.long));
  const bad = (t: string) => (parse(t) === null ? 'Type an amount such as 20,000, or -20,000 for a loss.' : null);
  const change = (k: 'short' | 'long', t: string) => { (k === 'short' ? setShort : setLong)(t); const v = parse(t); if (v !== null) set({ others: { ...others, [k]: v } }); };
  return (
    <Disclosure summary={others.short || others.long ? 'Your other sales this year are counted' : 'Have you sold anything else this year?'}>
      <div className="nx-stack">
        <p>Sales of shares and share funds since 1 April, in the {year} tax year. Put a minus in front of a loss. Your broker’s tax report has both figures.</p>
        <div className="fs-two">
          <Input label="Short-term gain or loss" maxLength={16} value={short} onChange={e => change('short', e.target.value)} error={bad(short)} hint={`Held for ${months} months or less`} />
          <Input label="Long-term gain or loss" maxLength={16} value={long} onChange={e => change('long', e.target.value)} error={bad(long)} hint="Held for longer" />
        </div>
      </div>
    </Disclosure>
  );
}
