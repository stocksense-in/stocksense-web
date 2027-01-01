'use client';
// "Regular or direct?": the parts the check-up and the fund page share. The arithmetic is in lib/regular.ts.
import Link from 'next/link';
import { useState } from 'react';
import { RATES } from '@/lib/goals';
import { fundSplit, type FundQuote } from '@/lib/checkup';
import { fmtDate } from '@/lib/dates';
import { fmtRupees } from '@/lib/api';
import { gapPct, gapSentence, measured, outcomes, planningRate, SAME, yearCost } from '@/lib/regular';
import { rulesOn, TEXT_DAY, todayInIndia } from '@/lib/rules';
import { count, monthYear, pct, time } from '@/lib/rulesWords';
import { fundKind, taxRange } from '@/lib/tax';
import { BarList } from '../../ui/BarList';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput, Slider } from '../../ui/Field';
import { Facts } from '../../ui/Stat';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { LessonLink } from '../course/LessonLink';
import '../regular.css';

const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const MOST = 1e10; // more than anyone types on purpose; past it the bars say nothing
const percent = (rate: number) => `${Number((rate * 100).toFixed(1))}%`;

export function WhichPlan() {
  return (
    <Disclosure summary="Not sure which plan you hold?">
      <p>Read the fund’s full name in your statement or app. If it says <strong>Direct</strong>, it’s the direct plan. If it says <strong>Regular</strong>, or nothing at all, it’s the regular plan: about one regular plan in five doesn’t say so in its name.</p>
      <p>Plans bought through a bank, an agent or an adviser who is paid by the fund are nearly always regular.</p>
      <p>The statement (CAS) from CAMS or KFintech lists the full name of every fund you hold.</p>
    </Disclosure>
  );
}

/** What moving from the regular plan to the direct one involves, for a fund of this category. `gain` is what is on paper now. */
export function Switching({ category, name, gain }: { category: string; name: string; gain?: number | null }) {
  const kind = fundKind(category, name), tax = gain == null ? null : taxRange(gain, kind, todayInIndia()), r = rulesOn(TEXT_DAY);
  return (
    <Disclosure summary="If you want to move to the direct plan">
      <p><strong>New money first.</strong> A new SIP can go into the direct plan while your old units stay where they are. Nothing is sold, so there is no tax. The old SIP carries on until you stop it.</p>
      <p><strong>Moving old units is a sale for tax,</strong> even though it’s the same fund and no money reaches your bank.{' '}
        {tax ? <>On your gain of {rupees(gain!)}, that is about {rupees(tax.long)} if you’ve held all of it for over {time(r.months.equity)} and about {rupees(tax.short)} if for less, with no other sales this year. </>
          : gain != null && gain <= 0 ? 'You have no gain on it now, so there is nothing to tax today. '
          : kind === 'equity' ? `After more than ${time(r.months.equity)}, gains above ₹${r.exempt / 100_000} lakh a year are taxed at ${pct(r.long)}. Before that, all of the gain is taxed at ${pct(r.short)}. `
          : kind === 'debt' ? `For a fund like this, gains on units bought since ${monthYear(r.debtFrom)} are added to your income and taxed at your own rate. `
          : 'How much depends on what the fund holds and how long you’ve had it. '}
        The new units then start their own year.</p>
      <p><strong>Exit load.</strong> Funds stopped charging it for a move from regular to direct within the same fund in April 2025. Moving to a different fund can still cost one.</p>
      {/\belss\b|tax saver/i.test(`${category} ${name}`) ? <p><strong>This is an ELSS fund.</strong> Units can’t be moved until {count(r.elssYears)} years after you bought them, and each SIP payment has its own {count(r.elssYears)} years. Units you move start a new {count(r.elssYears)} years.</p> : null}
      <p><strong>What you’d give up.</strong> The commission pays for someone. If they planned with you, handle your paperwork and keep you from selling in a fall, that can be worth more than it costs. If you haven’t heard from them in years, it is hard to say what it pays for.</p>
    </Disclosure>
  );
}

/** On a regular plan someone holds: what its commission costs a year, and over ten and twenty. */
export function CommissionCost({ fund, value, gain }: { fund: FundQuote; value: number | null; gain: number | null }) {
  const m = measured(fund.regular), rate = planningRate(fundSplit(fund).split, RATES);
  if (!fund.regular) return <section><h3>What the commission costs</h3><p>We couldn’t match this fund’s regular plan for certain, so we can’t say what it costs or value your units.</p></section>;
  if (!m || m.gap < SAME) return <section><h3>What the commission costs</h3><p>{gapSentence(fund.regular)}</p></section>;
  const at = (years: number) => outcomes({ lump: value ?? 0, years, rate, gap: m.gap }).less;
  return (
    <section className="rg-cost">
      <h3>What the commission costs</h3>
      {value ? <p className="rg-big">About <strong className="nx-num">{rupees(yearCost(value, m.gap))}</strong> a year on {rupees(value)}</p> : null}
      <p>{gapSentence(fund.regular)} It holds the same investments as the direct plan. The difference mostly pays whoever sold it to you.</p>
      {value ? (
        <>
          <Facts items={[{ label: 'Less after 10 years (estimate)', value: rupees(at(10)) }, { label: 'Less after 20 years (estimate)', value: rupees(at(20)) }]} />
          <p className="nx-note">Estimates, not forecasts: they leave today’s amount in, let the direct plan earn {percent(rate)} a year, as the goal planner does, and the regular plan {gapPct(m.gap)} less.</p>
        </>
      ) : null}
      <Switching category={fund.category} name={fund.name} gain={gain} />
      <LessonLink id="regular-direct" ask="New to this?" />
    </section>
  );
}

/** On a fund's page: how far its regular plan fell behind, and what that comes to on an amount. */
export function RegularCard({ f }: { f: FundQuote }) {
  const [how, setHow] = useState<'monthly' | 'once'>('monthly');
  const [monthly, setMonthly] = useState<number | null>(5000);
  const [once, setOnce] = useState<number | null>(100_000);
  const [years, setYears] = useState(10);
  const r = f.regular, m = measured(r), said = gapSentence(r);
  if (!r || !said) return null;
  const amount = how === 'monthly' ? monthly : once, rate = planningRate(fundSplit(f).split, RATES);
  const o = m && m.gap >= SAME && amount ? outcomes({ ...(how === 'monthly' ? { monthly: amount } : { lump: amount }), years, rate, gap: m.gap }) : null;
  return (
    <Card className="rg-card">
      <SectionHeader title="Regular or direct?" tip={<InfoTip term="Regular and direct plans">Every fund comes in both. They hold the same things, but the regular plan also pays a commission to whoever sold it, every year, out of your money.</InfoTip>} />
      <p>{said}</p>
      {m && m.gap >= SAME ? (
        <>
          <div className="rg-calc">
            <div className="nx-stack">
              <Segmented label="How you invest" value={how} onChange={setHow} options={[{ id: 'monthly', label: 'Every month' }, { id: 'once', label: 'Once' }]} />
              {how === 'monthly' ? <RupeeInput label="Amount a month" value={monthly} onChange={setMonthly} max={MOST} /> : <RupeeInput label="Amount" value={once} onChange={setOnce} max={MOST} />}
              <Slider label="For how long" value={years} onChange={setYears} min={1} max={30} format={v => `${v} ${v === 1 ? 'year' : 'years'}`} />
            </div>
            {o ? (
              <div>
                <BarList max={o.direct} items={[{ label: 'Direct plan', value: o.direct, shown: rupees(o.direct) }, { label: 'Regular plan', value: o.regular, shown: rupees(o.regular) }]} />
                <p className="rg-less" role="status"><strong className="nx-num">{rupees(o.less)} less</strong> in the regular plan, on {rupees(o.put)} put in</p>
              </div>
            ) : <p className="nx-note">Enter an amount to compare the two.</p>}
          </div>
          <p className="nx-note">An estimate, not a forecast: the direct plan earns {percent(rate)} a year here, as in the goal planner, and the regular plan {gapPct(m.gap)} less.</p>
        </>
      ) : null}
      <Disclosure summary="How we measured it">
        <p>We compare both plans’ unit values (NAV) from AMFI on the same dates, up to {fmtDate(r.nav_date)}. It is what the regular plan did cost, not a quoted fee.</p>
        <Facts items={([[1, r.gap_1y], [3, r.gap_3y], [5, r.gap_5y]] as const).map(([y, g]) => ({ label: y === 1 ? 'Less over the last year' : `Less a year over ${y} years`, value: g == null ? 'Too new' : gapPct(g) }))} />
      </Disclosure>
      <Switching category={f.category} name={f.name} />
      <p className="nx-note">Hold the regular plan? <Link href="/checkup" className="nx-text-link">Add it to What I own</Link> to see what it costs you.</p>
      <LessonLink id="regular-direct" ask="New to this?" />
    </Card>
  );
}
