'use client';
// What monthly SIPs into NIFTY 50 returned from every start month: the spread behind the single planning
// rate. The sums are in lib/sipHistory.ts. Loaded when it is first opened.
import { useEffect, useState } from 'react';
import { api, type SipHistory } from '@/lib/api';
import { RATES } from '@/lib/goals';
import { bins, monthName, pct, scale, share, shareAtLeast, signed, summary } from '@/lib/sipHistory';
import { BarChart } from '../../ui/BarChart';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Facts, Stat, StatGrid } from '../../ui/Stat';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';
import { rupees, StillLoading, yearsText } from '../plan/parts';

export function SipOutcomes() {
  const [opened, setOpened] = useState(false);
  return (
    <details className="nx-more" onToggle={e => { if (e.currentTarget.open) setOpened(true); }}>
      <summary>What SIPs have really returned<Icon name="chevron-down" size={18} /></summary>
      <div className="nx-more-body">{opened ? <Outcomes /> : null}</div>
    </details>
  );
}

function Outcomes() {
  const [doc, setDoc] = useState<SipHistory | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [years, setYears] = useState(5);
  const [typed, setTyped] = useState<number | null>(10_000);
  useEffect(() => {
    let alive = true;
    api.sipHistory().then(d => { if (alive) setDoc(d); });
    return () => { alive = false; };
  }, [attempt]);

  if (doc === undefined) return <Loading what="past SIP results"><Skeleton w="60%" /><Skeleton h={180} /><StillLoading /></Loading>;
  const p = doc?.periods.find(x => x.years === years) ?? doc?.periods[0];
  if (!doc || !p?.windows.length) return <ErrorState title="We couldn’t load past SIP results" onRetry={() => { setDoc(undefined); setAttempt(a => a + 1); }}>Your goals are saved. Check your connection and try again.</ErrorState>;

  const amount = typed ?? 0;
  const money = (v: number) => rupees(scale(v, doc.amount, amount));
  const invested = amount * p.months;
  const b = bins(p.windows);
  const range = (x: { lo: number; hi: number }) => `${signed(x.lo, 0)} to ${signed(x.hi, 0)}`;
  const text = summary(p, doc.fd_rate);
  return (
    <div className="nx-stack gl-sip">
      <p className="nx-prose">Our estimates use one rate; real markets don’t. This is the same amount put into {doc.index} every month, starting in each month from {doc.first_month ? monthName(doc.first_month) : 'the first on record'} on, and valued {yearsText(p.years)} later.</p>
      <div className="gl-sip-ask">
        <div className="nx-field"><span className="nx-label">Kept for</span><Segmented label="Kept for" value={String(p.years)} onChange={v => setYears(Number(v))} options={doc.periods.map(x => ({ id: String(x.years), label: yearsText(x.years) }))} /></div>
        <RupeeInput label="Each month" value={typed} onChange={setTyped} max={1e9} />
      </div>
      <p><strong>{text}</strong></p>
      <StatGrid>
        <Stat label="Middle result" value={`${signed(p.median_xirr)} a year`} note="Half the start months did better, half worse" />
        <Stat label="Eight in ten were between" value={`${signed(p.p10_xirr)} and ${signed(p.p90_xirr)}`} note="A year. One in ten did worse, one in ten better" />
        <Stat label="Put in" value={rupees(invested)} note={`${rupees(amount)} for ${p.months} months`} />
        <Stat label="Middle end value" value={money(p.median_value)} note={`At a fixed ${pct(doc.fd_rate, 0)} a year: ${money(p.fd_value)}`} />
      </StatGrid>
      <div>
        <h3>How many start months ended at each yearly return</h3>
        <BarChart height={200} name="start months" format={v => String(v)} bars={b.map(x => ({ label: range(x), value: x.count }))} summary={text} />
        <Disclosure summary="Show as table"><Facts items={b.map(x => ({ label: `${range(x)} a year`, value: `${x.count} start month${x.count === 1 ? '' : 's'}` }))} /></Disclosure>
      </div>
      <p>The worst turned {rupees(invested)} into {money(p.worst.value)}. The highest started in {monthName(p.best.start)} and returned {signed(p.best.xirr)} a year: {money(p.best.value)}. We estimate {pct(RATES.equity, 0)} a year for shares; {share(shareAtLeast(p.windows, RATES.equity))} of these SIPs reached it.</p>
      <p className="nx-note">
        {doc.includes_dividends ? '' : `Dividends are left out${doc.dividend_yield ? `: about ${pct(doc.dividend_yield)} a year, which an index fund would have reinvested` : ''}. `}
        Fund costs and tax are not included. The start months overlap, so this is one stretch of history, {doc.first_month?.slice(0, 4)} to {doc.valued_to?.slice(0, 4)}, not {p.count} separate tries. What happened, not a forecast.
      </p>
    </div>
  );
}
