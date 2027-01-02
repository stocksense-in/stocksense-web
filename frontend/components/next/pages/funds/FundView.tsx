'use client';
// One fund: its record in a sentence, the chart, four measures against similar funds, the goal planner's
// checks and the facts. Readings and scales come from lib/mf.ts, the planner's rules from lib/funds.ts.
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fmtRupees } from '@/lib/api';
import { ordinal } from '@/lib/inr';
import { practiceFundHref } from '@/lib/links';
import { loadFunds } from '@/lib/fundLoader';
import { pageHref } from '@/lib/nav';
import { dropOut, type Fund, FUND_QUERIES, MIN_BEAT, MIN_PERIODS, nextInLine, pickFunds, SHOW } from '@/lib/funds';
import {
  fmtAge, fmtDate, type FundDetail, headline, inShort, isTracker, kindOf, lastYears, type Measure, medianOf, type Medians, oneOffNote, minAge, navChange, pct, plannerKind,
  RANGES, readConsistency, readDrawdown, readReturn, readVolatility, type Reading, scaleOf, verdict, yearEnds,
} from '@/lib/mf';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { LineChart } from '../../ui/LineChart';
import { Meter } from '../../ui/Meter';
import { Facts } from '../../ui/Stat';
import { Loading, Skeleton } from '../../ui/State';
import { Change } from '../../ui/Price';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { BeforeYouBuy } from './BeforeYouBuy';
import { BEAT_MEANS, FALL_MEANS } from './FundList';
import { type Loaded, minus, missing, ruleWords } from './shared';
import { LessonLink } from '../course/LessonLink';
import { laterPanel } from '../../ui/later';

// Three calculators below the chart, a third of the page's code: they come while the chart is being read.
const HeldCard = laterPanel('what past starts came to', () => import('./Held').then(m => m.HeldCard));
const MySipCard = laterPanel('your SIP', () => import('./Held').then(m => m.MySipCard));
const RegularCard = laterPanel('regular or direct', () => import('../regular/Regular').then(m => m.RegularCard));

const START = 10_000;
const unit = (v: number) => fmtRupees(v, v >= 1000 ? 0 : 2);
const axisUnit = (v: number) => fmtRupees(v, v % 1 ? 1 : 0);
const month = (iso: string, place: 'axis' | 'tip') => place === 'tip' ? fmtDate(iso)
  : new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const span = (years: number) => (years >= 0.95 ? `${Number(years.toFixed(1))} ${years.toFixed(1) === '1.0' ? 'year' : 'years'}` : `${Math.max(1, Math.round(years * 12))} months`);

export function FundView({ fund: f, compareHref }: { fund: FundDetail; compareHref: string }) {
  const planner = useMemo(() => plannerKind({ category: f.category, tracks: f.tracks }, FUND_QUERIES), [f.category, f.tracks]);
  const need = minAge(kindOf(f), planner?.q);
  const tracker = isTracker(f);

  // The other funds of its kind: for the planner's rule, and to compare trackers of one index with each other.
  const [peers, setPeers] = useState<Loaded<Fund[]>>(undefined);
  const wants = !!planner || !!f.tracks;
  useEffect(() => {
    if (!wants) return;
    let alive = true;
    loadFunds(planner?.q ?? { category: f.category, tracks: f.tracks ?? undefined, style: 'passive', minAge: 3 }).then(r => { if (alive) setPeers(r); });
    return () => { alive = false; };
  }, [wants, planner, f.category, f.tracks]);

  const middle: Medians | null = tracker ? (f.tracks && peers ? medianOf(peers) : null) : f.category_median;
  // Falls are compared with similar funds over the same weeks: a middle that includes funds opened since the last crash looks too calm.
  const median = middle && f.similar_drawdown != null ? { ...middle, max_drawdown: f.similar_drawdown } : middle;
  const compare = <ButtonLink href={compareHref} scroll={false} variant="primary" block>Compare with similar funds</ButtonLink>;
  const practise = (text: string) => <ButtonLink href={practiceFundHref(f.code)} block>{text}</ButtonLink>;

  return (
    <>
      <p className="fd-lead">{headline(f, median, need)}</p>
      {oneOffNote(f) ? <p className="nx-note fd-once">{oneOffNote(f)}</p> : null}
      {f.moved ? <p className="nx-note fd-once">Until {month(f.moved.on, 'axis')} this was {f.moved.was}, run by {f.moved.amc}. Its record here runs through the change, so part of it is another fund company’s work.</p> : null}
      <div className="fd-grid">
        <NavCard f={f} />
        <Measures f={f} median={median} tracker={tracker} />
        <div className="fd-side">
          <PlannerCard f={f} planner={planner} peers={peers} />
          <div className="fd-compare nx-stack">{compare}{practise('Practise buying it')}</div>
          <p className="nx-note">Never started a SIP? <Link className="nx-text-link" href={pageHref('sip', `?fund=${f.code}`)}>Rehearse the first one with this fund</Link>.</p>
          <LessonLink id="choosing-fund" ask="Not sure what to compare?" />
        </div>
        <div className="fd-rest">
          <div className="fd-regular"><HeldCard f={f} /></div>
          <MySipCard f={f} needs={need} />
          <BeforeYouBuy f={f} />
          {f.regular ? <div className="fd-regular"><RegularCard f={f} /></div> : null}
          <Card>
            <SectionHeader title="Facts" />
            <Facts items={[
              { label: 'Age', value: `${fmtAge(f.age_years)}${f.launched && f.launched < f.history_from && f.history_from > '2017-01-31' ? `, since ${fmtDate(f.launched)}; we hold its values from ${fmtDate(f.history_from)}` : f.launched ? `, since ${fmtDate(f.launched)}` : ''}` },
              { label: 'Smallest one-time purchase', value: f.min_investment != null ? fmtRupees(f.min_investment, 0) : 'Not reported' },
              { label: <>Yearly cost <InfoTip term="Yearly cost">{f.expense_ratio == null ? 'We don’t have this fund’s yearly cost yet. The returns here are after it.' : 'What the fund takes each year, a little every day. The returns here are after it.'} Also called the expense ratio.</InfoTip></>,
                value: f.expense_ratio != null ? `${pct(f.expense_ratio, 2)} a year` : 'Not reported' },
              { label: 'Kind', value: f.category },
              ...(f.tracks ? [{ label: 'Follows', value: f.tracks }] : []),
              { label: 'Fund company', value: f.amc },
              { label: 'AMFI code', value: f.code },
              ...(f.isin ? [{ label: 'ISIN', value: f.isin }] : []),
            ]} />
          </Card>
          <Card>
            <Disclosure summary="How this works">
              <p>The value of one unit (NAV) comes from AMFI, once a day, for the direct plan with the growth option.{f.regular ? '' : ' We couldn’t match this fund’s regular plan for certain, or it has none, so we don’t compare the two.'}</p>
              <p>{f.mixed && !f.kin && !f.tracks ? `AMFI lists it as ${f.category}, with funds that hold very different things, so this page compares it with none.` : <>Similar funds are the {f.category_funds} open {f.kin ? `${f.kin}${/funds/.test(f.kin) ? '' : ' funds'}, a narrower kind than AMFI’s ${f.category}` : `funds AMFI lists as ${f.category}`}{f.tracks ? `; this page compares it with the ones that also follow ${f.tracks === 'Gold' || f.tracks === 'Silver' ? f.tracks.toLowerCase() : `the ${f.tracks}`}` : ''}. The typical fund is the middle one.</>}</p>
              <p>History held from {fmtDate(f.history_from)}. Past returns say what happened, not what will.</p>
            </Disclosure>
          </Card>
        </div>
      </div>
      <div className="nx-footbar fp-two">{practise('Practise it')}{compare}</div>
    </>
  );
}

function NavCard({ f }: { f: FundDetail }) {
  const [range, setRange] = useState('5y');
  const years = RANGES.find(r => r.key === range)?.years ?? null;
  const shown = useMemo(() => lastYears(f.weekly, years), [f.weekly, years]);
  const x = useMemo(() => shown.map(p => p.date), [shown]);
  const series = useMemo(() => [{ label: 'Value of one unit', values: shown.map(p => p.nav) }], [shown]);
  const move = navChange(shown);
  const ends = useMemo(() => yearEnds(f.weekly), [f.weekly]);
  const first = shown[0], last = shown[shown.length - 1];
  const summary = move ? `Unit value from ${unit(first.nav)} on ${fmtDate(first.date)} to ${unit(last.nav)} on ${fmtDate(last.date)}, ${move.total < 0 ? 'down' : 'up'} ${Math.abs(move.total).toFixed(0)}% in total.` : 'Not enough history for a chart yet.';
  return (
    <Card className="fd-chart">
      <div className="fd-charthead">
        <div>
          <p className="nx-item-sub">Value of one unit, {fmtDate(f.nav_date)} <InfoTip term="Value of one unit">The price of one unit, called NAV. A low NAV isn’t cheap and a high one isn’t dear: only the change matters.</InfoTip></p>
          <p className="fd-unit"><strong className="nx-num">{fmtRupees(f.nav, 2)}</strong>{move ? <Change pct={move.total} digits={1} period="in total" /> : null}</p>
        </div>
        <Segmented label="How far back" value={range} onChange={setRange} options={RANGES.map(r => ({ id: r.key, label: r.label, name: r.years ? `${r.years} ${r.years === 1 ? 'year' : 'years'}` : 'All of its history' }))} />
      </div>
      <LineChart x={x} series={series} format={unit} formatAxis={axisUnit} formatX={(v, place) => month(String(v), place)} summary={summary} height={280} />
      {move ? (
        <p className="fd-became">
          <strong>{fmtRupees(START, 0)} became {fmtRupees(Math.round(START * (1 + move.total / 100)), 0)}</strong> in {span(move.years)}{move.yearly != null && move.years > 1.05 ? `, ${minus(pct(move.yearly))} a year` : ''}.
          {years && move.years < years - 0.1 ? ' That is its whole history.' : ''}
        </p>
      ) : null}
      {ends.length ? (
        <Disclosure summary="Show as table">
          <table className="nx-table fd-years">
            <caption className="nx-sr">Value of one unit at the end of each year</caption>
            <thead><tr><th scope="col">Last value of</th><th scope="col" className="nx-td-num">One unit</th><th scope="col" className="nx-td-num">Change in the year</th></tr></thead>
            <tbody>{ends.map(e => <tr key={e.year}><td>{e.year}<small>{fmtDate(e.date)}</small></td><td className="nx-td-num">{unit(e.nav)}</td><td className="nx-td-num">{e.change === null ? 'First year held' : <Change pct={e.change} digits={1} />}</td></tr>)}</tbody>
          </table>
        </Disclosure>
      ) : null}
    </Card>
  );
}

/** A fund with nothing like it to stand beside. */
const alone = (f: FundDetail) => !!f.mixed && !f.kin && !f.tracks;

function Measures({ f, median, tracker }: { f: FundDetail; median: Medians | null; tracker: boolean }) {
  const list: { m: Measure; label: string; per?: string; digits: number; reading: Reading; needs: number; means: ReactNode; more?: ReactNode }[] = [
    { m: 'return_3y', label: '3-year return', per: 'a year', digits: 1, needs: 3, reading: readReturn(f.one_off?.return_3y ?? f.return_3y, median?.return_3y, 3),
      means: 'The steady yearly rate that turns the unit value of three years ago into today’s, after the fund’s cost. Compare it with funds of the same kind only.',
      more: f.one_off?.return_3y != null ? `${minus(pct(f.one_off.return_3y))} a year without a gain that came once. That is the figure we compare.` : null },
    { m: 'rolling_3y_beat_pct', label: 'Beat similar funds', per: 'of the time', digits: 0, needs: 3.5, reading: readConsistency(f.rolling_3y_beat_pct, f.rolling_3y_periods), means: BEAT_MEANS },
    { m: 'max_drawdown', label: 'Worst fall', digits: 0, needs: 0.5, reading: readDrawdown(f.max_drawdown, median?.max_drawdown, f.history_from, f.launched),
      means: <>{FALL_MEANS}{f.similar_drawdown != null ? ' The typical fund here is the middle of similar funds that were open for all of this fund’s history, over the same weeks.' : ''}</>,
      more: f.max_drawdown != null && f.max_drawdown <= -0.5 ? <>{fmtRupees(START, 0)} would have become {fmtRupees(Math.round(START * (1 + f.max_drawdown / 100)), 0)} at the lowest point{f.drawdown_trough ? `, in ${month(f.drawdown_trough, 'axis')}` : ''}.</> : null },
    { m: 'volatility', label: 'Ups and downs', per: 'a year', digits: 1, needs: 1, reading: readVolatility(f.volatility, median?.volatility),
      means: 'How far the unit value usually swings in a year, up or down. Lower is a smoother ride. Also called volatility.' },
  ];
  return (
    <Card className="fd-measures" aria-label="Four measures">
      {list.filter(x => !(tracker && x.m === 'rolling_3y_beat_pct')).map(x => {
        const value = f[x.m], typical = median?.[x.m] ?? null;
        const show = (v: number) => minus(pct(v, x.digits));
        const at = value != null && x.m === 'return_3y' ? f.one_off?.return_3y ?? value : value; // the scale shows the figure the reading compares
        const s = at == null ? null : scaleOf(x.m, at, typical);
        return (
          <div key={x.m} className="fd-measure">
            <h2>{x.label}<InfoTip term={x.label}>{x.means}{x.reading.text ? <><br /><br />{minus(x.reading.text)}</> : null}</InfoTip></h2>
            <p className="fd-value">{value == null ? (alone(f) && x.m === 'rolling_3y_beat_pct' ? 'Not compared' : missing(f, x.needs)) : show(value)}{value != null && x.per ? <span> {x.per}</span> : null}</p>
            {at != null && s ? <Meter label={`${x.label}${typical === null ? '' : `, typical fund ${show(typical)}`}`} value={at} {...s} format={v => minus(pct(v, Math.abs(v) % 1 ? x.digits || 1 : 0))} /> : null}
            <p>{inShort(x.m, x.reading.tone) ?? (value == null && !(alone(f) && x.m === 'rolling_3y_beat_pct') ? 'It needs a longer record.' : alone(f) ? 'Nothing fair to compare it with' : x.m === 'max_drawdown' && typical !== null ? 'Barely falls, like others of its kind' : x.m === 'rolling_3y_beat_pct' ? 'Too early to say' : tracker ? 'No typical figure for this index' : 'Nothing to compare it with')}{typical === null ? '' : <span className="fd-typical"> Typical fund: {show(typical)}</span>}</p>
            {x.more ? <p className="nx-note">{x.more}</p> : null}
          </div>
        );
      })}
    </Card>
  );
}

function PlannerCard({ f, planner, peers }: { f: FundDetail; planner: ReturnType<typeof plannerKind>; peers: Loaded<Fund[]> }) {
  const run = useMemo(() => {
    if (!planner || !peers) return null;
    const all = peers.some(p => p.code === f.code) ? peers : [...peers, f];
    const ranked = pickFunds(all, planner.q, all.length);
    const listed = pickFunds(all, planner.q, SHOW).find(p => p.fund.code === f.code);
    return { v: verdict(f, planner.kind, planner.q, ranked, SHOW, MIN_PERIODS, MIN_BEAT), byCost: ranked[0]?.byCost, listed, own: ranked.find(p => p.fund.code === f.code) };
  }, [planner, peers, f]);

  if (!planner) {
    return (
      <Card>
        <SectionHeader title="Planner’s checks" />
        <p>Goals don’t usually need this kind of fund.{f.category === 'Sectoral/Thematic' ? ' It bets on one part of the economy, so it can fall further than the market.' : ''}</p>
        <p className="fd-gap nx-alone"><Link href="/funds" className="nx-text-link">Kinds a goal usually needs</Link></p>
      </Card>
    );
  }
  const { q } = planner;
  return (
    <Card>
      <SectionHeader title="Planner’s checks" sub={`For ${planner.kind}, by the goal planner’s own rule.`} />
      {peers === null ? <p>The other funds of this kind didn’t load, so the checks can’t be run. Open the fund again to retry.</p>
        : !run ? <Loading what="the planner’s checks"><Skeleton w="70%" /><Skeleton w="55%" /><Skeleton w="62%" /></Loading> : (
          <>
            <ul className="fd-checks">
              <li data-ok={run.v.passes}><Mark ok={run.v.passes} /><strong>{run.v.passes ? `Passes: ${ordinal(run.v.rank!)} of ${run.v.of} that do` : 'Doesn’t pass yet'}</strong></li>
              {run.v.checks.map(c => <li key={c.label}><Mark ok={c.ok} />{c.label}</li>)}
            </ul>
            {run.v.listed ? <p className="nx-note">One of the {SHOW} the planner shows for this kind.</p> : null}
            <Disclosure summary={run.v.passes ? 'What would remove it' : 'How the planner chooses'}>
              {run.listed ? <p>{dropOut(run.listed, q)} {run.listed.next ? nextInLine(run.listed.next, q, run.byCost) : ''}</p>
                : run.own && q.style !== 'passive' ? <p>{dropOut(run.own, q)}</p>
                : run.own ? <p>It passes on age and record alone, so only closing would take it off.</p> : null}
              <p>{ruleWords(q, run.byCost)}</p>
            </Disclosure>
          </>
        )}
      <p className="fd-gap nx-alone"><Link href="/goals" className="nx-text-link">Open the goal planner</Link></p>
    </Card>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return <span className="fd-mark" data-ok={ok}><Icon name={ok ? 'check' : 'alert'} size={18} /><span className="nx-sr">{ok ? 'Passes: ' : 'Worth a look: '}</span></span>;
}
