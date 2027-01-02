'use client';
import { useEffect, useState } from 'react';
import { api, type SipHistory } from '@/lib/api';
import { EXAMPLE_LOAD, FAILS, missed, raisedTo, limitOf, outgrows, sale, sellAfter, YEAR_ONE, type Fall, type Run, type Sell } from '@/lib/firstSip';
import { badOff, RATES } from '@/lib/goals';
import { addMonths } from '@/lib/goalTrack';
import { roughly } from '@/lib/invest';
import { rulesOn, TEXT_DAY } from '@/lib/rules';
import { pct, time } from '@/lib/rulesWords';
import { DEFAULT_SLAB, fundKind, yearTax } from '@/lib/tax';
import { Disclosure } from '../../ui/Disclosure';
import { Facts } from '../../ui/Stat';
import { percent, rupees, yearsText } from '../plan/basics';
import { about, Ask, less, Step, type StepProps } from './parts';

/** Yearly return of a bad first year: what about 1 in 10 did worse than, for what the fund holds. */
const badYear = (r: Run): number => (r.fund.shares === 1 ? YEAR_ONE.low : r.fund.shares === 0 && r.fund.rate === RATES.gold ? YEAR_ONE.gold : r.fund.rate - badOff(1, r.fund.shares));
/** The worst one-year SIP so far, in money: its yearly rate, −65.5%, is about twice what was lost, since most of the money was in for less than a year. */
const worstYear = (amount: number) => sale(amount, 12, YEAR_ONE.worst, null);

export function LaterStep({ run, set, onNext, onBack }: StepProps) {
  const sip = run.mode !== 'once';
  return (
    <Step title="The years after" sub={sip ? 'Four things that happen to ordinary SIPs. Try them here first.' : 'Two things that happen to ordinary investments. Try them here first.'} next="See what you chose" onNext={onNext} onBack={onBack}>
      {sip ? <Bounce run={run} set={set} /> : null}
      <FirstFall run={run} set={set} sip={sip} />
      {sip ? <Raise run={run} /> : null}
      <Selling run={run} set={set} sip={sip} />
    </Step>
  );
}

type Part = Pick<StepProps, 'run' | 'set'>;

function Bounce({ run, set }: Part) {
  return (
    <Ask title="Month 3: your account is short on the SIP date" sub={`The bank can’t pay the ${rupees(run.amount)}, so the payment bounces.`} value={run.bounce} onChange={bounce => set({ bounce })}
      options={[{ id: 'ready', label: 'Have the money there next month' }, { id: 'leave', label: 'Leave it for now' }]}>
      {run.bounce === 'ready' ? <>
        <h4>One month is missed, and the SIP carries on</h4>
        <p>No units are bought for that month. The fund house writes to you after the first failure. Your bank may charge for the bounce; its list of charges says how much. If you want that month back, make a one-time purchase in the same folio.</p>
      </> : run.bounce ? <>
        <h4>After {FAILS} failures in a row, the SIP is cancelled</h4>
        <p>That’s the rule for monthly SIPs, and the fund house tells you when it happens. What you’ve already bought stays invested. To go on, you start a new SIP. Each failure can cost a bank charge, so if money is tight, pausing is better than letting it bounce.</p>
      </> : null}
    </Ask>
  );
}

function FirstFall({ run, set, sip }: Part & { sip: boolean }) {
  const [history, setHistory] = useState<SipHistory | null>(null);
  const all = run.fund.shares === 1;
  useEffect(() => { if (!all) return; const ctl = new AbortController(); api.sipHistory(ctl.signal).then(h => { if (!ctl.signal.aborted) setHistory(h); }); return () => ctl.abort(); }, [all]);
  const rate = badYear(run), year = sale(run.amount, 12, rate, null, !sip), down = year.value < year.put, worst = worstYear(run.amount);
  const { amount, years, fund } = run, skipped = missed(amount, 3, 12, years, fund.rate), rest = missed(amount, years * 12 - 12, 12, years, fund.rate);
  const options: { id: Fall; label: string }[] = [{ id: 'carry', label: 'Carry on' }, ...(sip ? [{ id: 'pause', label: 'Pause for three months' }, { id: 'stop', label: 'Stop the SIP' }] as const : []), { id: 'sell', label: 'Sell it all' }];
  const record = history?.periods.filter(p => p.years === 3 || p.years === 5) ?? [];
  return (
    <Ask title={down ? 'After a year, it’s worth less than you put in' : 'After a year, it has hardly grown'} value={run.fall} onChange={fall => set({ fall })} options={options}
      sub={<>You put in {rupees(year.put)}. In a bad year it could stand at about <strong className="nx-num">{about(year.value)}</strong>. {all ? `Of ${YEAR_ONE.count} one-year SIPs in the NIFTY 50 since ${YEAR_ONE.since}, 1 in 10 did worse than that, and the worst ${sip ? `left about ${about(worst.value)} of the ${rupees(worst.put)}` : `lost about ${Math.round((1 - worst.value / worst.put) * 100)}% of what went in`}.` : 'About 1 year in 10 has been worse, for what this fund holds.'}</>}>
      {run.fall === 'carry' ? <>
        <h4>{sip ? 'The same amount buys more units while it’s down' : 'Nothing is lost until you sell, and nothing is promised either'}</h4>
        <p>{down ? 'A fall in the first year is ordinary. It says little about whether you chose well.' : 'A slow first year is ordinary.'} What matters is that you don’t need this money soon.</p>
        {record.length ? <p>Over longer times fewer lost money. {record.map(p => `Of ${p.count} ${p.years}-year SIPs in the NIFTY 50, ${(p.lost * 100).toFixed(1)}% ended below what went in`).join('. ')}. Dividends aren’t counted, and the past promises nothing.</p> : null}
      </> : run.fall === 'pause' ? <>
        <h4>Three payments of {rupees(amount)} stay with you</h4>
        <p>{skipped > 0 ? `By year ${years} they’d have grown to about ${about(skipped)}, if growth is as assumed. ` : ''}It’s a fair choice when money is tight. As a way to dodge a fall, it skips the months when units are cheapest.</p>
        <p>Pausing is a facility, not a right, and each fund house has its own rules. One allows up to three instalments, another one to six months with 15 days’ notice.</p>
      </> : run.fall === 'stop' ? <>
        <h4>No penalty, and it ends within two working days of asking</h4>
        <p>What you’ve bought stays invested, and you can sell it or leave it. Cancel it where you set it up: stopping only at the bank counts as failed payments.</p>
        {rest > 0 ? <p>The payments from year 2 on would have come to about {about(rest)} by year {years}, if growth is as assumed. If this is for a goal, work out how else you’ll reach it before you stop.</p> : null}
      </> : run.fall === 'sell' ? <>
        <h4>{down ? `A fall on paper becomes a loss of about ${rupees(year.put - roughly(year.value))}` : 'You leave with a little more than you put in'}</h4>
        <p>Before any exit load. Selling is right when the money is needed, or when the fund no longer fits what it’s for. A bad first year alone is neither.</p>
        {down ? <p>A loss can be set against gains on other sales in the same year, which lowers the tax on them.</p> : null}
      </> : null}
    </Ask>
  );
}

function Raise({ run }: { run: Run }) {
  const cap = limitOf(run.limit ?? 'double', run.amount), pct = run.raise || 10, next = raisedTo(run.amount, pct, 1), over = outgrows(run.amount, pct, cap, run.years);
  return (
    <section className="fs-ask">
      <h3>After a year: raising the amount</h3>
      <div className="fs-follows">
        <h4>{next > cap ? `${rupees(next)} is more than your mandate allows` : `${rupees(next)} a month fits your mandate’s ${rupees(cap)}`}</h4>
        <p>{next > cap ? 'The raise is turned down, and the SIP goes on at the old amount. It’s easy to miss, and you’d think you were putting in more. A new mandate fixes it.' : over ? `At ${pct}% a year it fits until year ${over}, when you’d need a new mandate.` : `At ${pct}% a year it fits for all ${yearsText(run.years)}.`}</p>
        <p>You can ask for a yearly raise when you start, often called a step-up or top-up. If you didn’t, a second SIP in the same fund does the same. Some fund houses only change a raise by ending the SIP and starting another.</p>
      </div>
    </section>
  );
}

function Selling({ run, set, sip }: Part & { sip: boolean }) {
  const kind = fundKind(run.fund.category, run.fund.name), s = run.sell;
  const months = s ? sellAfter(s, run.years) : 0, sold = addMonths(TEXT_DAY, months), RULES = rulesOn(sold); // by what is known today of the rules of that day
  const x = sale(run.amount, months, run.fund.rate, kind === 'equity' ? RULES.months.equity : kind === 'other' ? RULES.months.other : null, !sip);
  const tax = kind ? yearTax([{ kind, term: 'short', gain: x.short }, { kind, term: 'long', gain: x.long }], DEFAULT_SLAB, sold) : null;
  const options: { id: Sell; label: string }[] = [{ id: 'early', label: 'After 8 months' }, ...(run.years > 2 ? [{ id: 'two', label: 'After 2 years' }] as const : []), { id: 'end', label: `After ${yearsText(run.years)}, as planned` }];
  return (
    <Ask title="Selling: when do you take it out?" sub={`If it grew ${percent(run.fund.rate)} a year. Selling is also called redeeming.`} options={options} value={s} onChange={sell => set({ sell })}>
      {s ? <>
        <Facts items={[
          { label: 'You put in', value: rupees(x.put) }, { label: 'It’s worth', value: rupees(x.value) },
          { label: `Exit load, if it’s ${EXAMPLE_LOAD.pct}% within ${EXAMPLE_LOAD.months} months`, value: x.load ? less(x.load) : '₹0' },
          { label: kind === 'equity' || x.short === 0 ? 'Tax on the gain' : `Tax on the gain, at the ${DEFAULT_SLAB}% slab`, value: tax ? (tax.tax ? less(tax.tax) : '₹0') : 'Depends on the fund' },
          ...(tax ? [{ label: 'You keep', value: <strong>{rupees(x.value - x.load - tax.tax)}</strong> }] : []),
        ]} />
        <p>{!sip ? (x.load ? 'It hasn’t been there for a year, so the whole amount pays the load.' : 'It has been there for over a year, so there’s no load.')
          : x.loaded === months ? 'Every instalment is under a year old, so each one pays the load.'
            : `Each instalment has its own clock. The last ${x.loaded} are under a year old and pay the load; the older ones don’t.`}{sip && run.raise && months > 12 ? ` This leaves out the ${run.raise}% you’d add each year, so both amounts would be larger.` : ''}</p>
        {kind === 'equity' ? <p>{x.long > 0 ? `Gains on units held over ${time(RULES.months.equity)} are long-term: the first ${rupees(RULES.exempt)} of them in a financial year is free of tax, and the rest is taxed at ${pct(RULES.long)}. ` : ''}{x.short > 0 ? `Gains on units held up to ${time(RULES.months.equity)} are taxed at ${pct(RULES.short)}. ` : ''}Both have {pct(RULES.cess)} cess on top.</p>
          : kind === 'debt' ? <p>Gains on a bond fund are taxed at your income tax slab rate, however long you hold it. If your slab is lower than {DEFAULT_SLAB}%, so is this.</p>
            : kind === 'other' ? <p>For a fund like this, gains are long-term after {time(RULES.months.other)}, at {pct(RULES.longOther)}. Before that they’re taxed at your slab rate.</p>
              : <p>How it’s taxed depends on how much of it is in Indian shares, and that can change. The fund house says which rule applies.</p>}
        <p>The load above is an example. We don’t hold each fund’s own, and some charge none. It’s in the scheme information document. SEBI’s ceiling is 3%.</p>
      </> : null}
      {s ? <Disclosure summary="How the money comes back">
        <p>Ask before 3 pm on a working day and you get that day’s price; later, the next working day’s. The money must reach your bank within 3 working days, or 5 for funds that are mostly overseas. If it’s late, the fund house owes you 15% a year in interest.</p>
        <p>The oldest units are sold first.</p>
      </Disclosure> : null}
    </Ask>
  );
}
