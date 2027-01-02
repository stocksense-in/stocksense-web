'use client';
// One fund over time, as the people in it lived it: every past stretch of the length someone has in mind, and their own
// SIP. The arithmetic and the sentences are in lib/held.ts; what a fund is held beside comes from backend/stocksense/mf_peers.py.
import { useMemo, useState } from 'react';
import { fmtRupees } from '@/lib/api';
import { held, type How, lengthsFor, mySip, openingLength, outOf, readSip, startMonths, type Stretch, type Worth } from '@/lib/held';
import { type AverageFund, CRASH, fmtDate, type FundDetail, kindOf, pct, similarName, usualYears } from '@/lib/mf';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput, Select } from '../../ui/Field';
import { LineChart } from '../../ui/LineChart';
import { type Column, Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { LessonLink } from '../course/LessonLink';
import { minus } from './shared';

const ONCE = 10_000, MONTHLY = 5_000;
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const yearly = (v: number | null) => (v === null ? '–' : minus(pct(v)));
const month = (iso: string) => new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const long = (years: number) => (years === 1 ? 'a year' : `${years} years`);
/** The first week an average has a value, among the fund's weeks. */
const from = (f: FundDetail, a: AverageFund) => f.weekly[a.values.findIndex(v => v !== null)]?.date;
const usable = (a: AverageFund | null | undefined) => (a && a.values.some(v => v !== null) ? a : null);

export function HeldCard({ f }: { f: FundDetail }) {
  const average = usable(f.average), nifty = usable(f.nifty);
  const lengths = useMemo(() => lengthsFor(f.weekly), [f.weekly]);
  const [how, setHow] = useState<How>('once');
  const [years, setYears] = useState(() => openingLength(f.weekly, usualYears(kindOf(f))));
  const h = useMemo(() => (years ? held(f.weekly, how, years, average, nifty) : null), [f.weekly, how, years, average, nifty]);
  const x = useMemo(() => h?.list.map(s => s.start) ?? [], [h]);
  const similar = average ? similarName(average) : '';
  const series = useMemo(() => (h ? [{ label: 'This fund', values: h.list.map(s => s.yearly) }, ...(average ? [{ label: `Average of ${similar}`, values: h.list.map(s => s.average) }] : [])] : []), [h, average, similar]);

  if (!h || !years) {
    return (
      <Card>
        <SectionHeader title="If you had held it before" />
        <p>There isn’t enough history yet. We hold prices from {fmtDate(f.history_from)}, and it takes about two years before one starting date can be compared with another.</p>
      </Card>
    );
  }
  const n = h.list.length, put = how === 'once' ? ONCE : MONTHLY * 12 * years;
  const rows = [{ name: 'Worst start', s: h.worst }, { name: 'Middle one', s: h.middle }, { name: 'Best start', s: h.best }];
  const columns: Column<typeof rows[number]>[] = [
    { key: 'name', label: 'Started', cell: r => <><strong>{r.name}</strong><small>{short(r.s.start)} to {short(r.s.end)}</small></> },
    { key: 'worth', label: `${rupees(put)} became`, num: true, cell: r => <strong>{rupees(put * r.s.worth)}</strong> },
    { key: 'yearly', label: 'A year', num: true, cell: r => yearly(r.s.yearly) },
    ...(average ? [{ key: 'average', label: `Average of ${similar}`, num: true, cell: (r: typeof rows[number]) => yearly(r.s.average) }] : []),
    ...(nifty ? [{ key: 'nifty', label: 'NIFTY 50 index funds', num: true, cell: (r: typeof rows[number]) => yearly(r.s.nifty) }] : []),
  ];
  const since = average ? from(f, average) : undefined;
  const gaps = rows.some(r => (average && r.s.average === null) || (nifty && r.s.nifty === null));
  return (
    <Card className="fh">
      <SectionHeader title="If you had held it before" tip={<InfoTip term="Every past stretch">One return, from one starting date, is luck as much as anything. This looks at every starting date in the history we hold.</InfoTip>} />
      <div className="fh-pick">
        <Segmented label="How the money went in" value={how} onChange={setHow} options={[{ id: 'once', label: 'All at once' }, { id: 'monthly', label: 'Every month' }]} />
        <Segmented label="For how long" value={String(years)} onChange={y => setYears(Number(y))} options={lengths.map(y => ({ id: String(y), label: `${y}Y`, name: y === 1 ? '1 year' : `${y} years` }))} />
      </div>
      <p className="fh-lead" role="status">
        <strong>{how === 'once' ? `${rupees(ONCE)} kept in for ${long(years)}` : `${rupees(MONTHLY)} a month for ${long(years)}, ${rupees(put)} in all,`} became {rupees(put * h.worst.worth)} at worst and {rupees(put * h.best.worth)} at best.</strong>{' '}
        {h.lost ? `${cap(outOf(h.lost, n))} ${h.lost === 1 ? 'start' : 'starts'} ended below the money put in.` : `No start ended below the money put in, out of ${n}.`}
      </p>
      <Table caption={`The worst, middle and best of ${n} starting dates`} columns={columns} rows={rows} rowKey={r => r.name} />
      {gaps ? <p className="nx-note">A dash means the average doesn’t go back that far.</p> : null}

      <h3>Return a year, by when you started</h3>
      <LineChart x={x} series={series} height={240} format={v => minus(pct(v))} formatAxis={v => minus(`${v.toFixed(0)}%`)} reference={{ value: 0, label: 'Money back, no more' }}
        formatX={(v, place) => (place === 'tip' ? `Started ${fmtDate(String(v))}` : short(String(v)))}
        summary={`Return a year over ${long(years)} by starting date, from ${yearly(h.worst.yearly)} for a start in ${short(h.worst.start)} to ${yearly(h.best.yearly)} for one in ${short(h.best.start)}.`} />

      <ul className="fh-points">
        {h.average && average ? <li>It did better than the average of {similar} in <strong>{outOf(h.average.ahead, h.average.of)}</strong> stretches we can compare.{h.average.of < n ? ` The other ${n - h.average.of} start before ${since ? month(since) : 'the average does'}, when there is no fair average to hold it against, so how it did in those isn’t in this.` : ''}</li> : null}
        {h.nifty ? <li>It did better than NIFTY 50 index funds, which simply copy 50 of the largest companies, in <strong>{outOf(h.nifty.ahead, h.nifty.of)}</strong>.</li> : null}
        {f.one_off ? <li>Every stretch that holds the week to {fmtDate(f.one_off.date)} got a gain of {pct(f.one_off.pct, 0)} that isn’t likely to come again.</li> : null}
        <li>{lowest(h.lowest, how)}</li>
        <li>Many of these starts tell the same story, because the stretches overlap: {h.separate === 1 ? `there isn’t room in this history for two of them` : `${h.separate} fit in this history`} without sharing dates.{!holdsShares(f) ? '' : f.history_from < '2020-02-01' ? ' There is one deep market crash in it, in 2020.' : ` ${f.launched && f.launched < '2020-01-01' ? 'We hold its values only from after the crash of 2020, so that fall isn’t in this.' : (f.max_drawdown ?? 0) <= CRASH ? '' : 'It starts after the crash of 2020, so it hasn’t been through a fall that deep.'}`}</li>
      </ul>
      <Disclosure summary="How we worked this out">
        {average ? <Averaged a={average} since={from(f, average)} /> : <p>We show no average for this kind, because {f.average === undefined ? 'the figures haven’t been worked out yet' : 'its funds hold such different things that an average would mislead, or too few of them follow the same index'}.</p>}
        <p>Prices are the last of each week. A monthly payment buys at the first price held in the month, and its return counts each payment only for the time it was in. The fund’s cost is taken out, tax isn’t.</p>
        <p>What happened from past dates says how rough the ride has been. It doesn’t say what comes next.</p>
      </Disclosure>
    </Card>
  );
}

/** Whether a market crash is a test of this kind of fund. */
const holdsShares = (f: FundDetail) => ['equity', 'hybrid'].includes(kindOf(f)) && f.category !== 'Arbitrage';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function lowest(s: Stretch, how: How): string {
  if (s.low > -0.5) return 'On the way, it never stood more than a hair below the money put in.';
  const down = `${Math.abs(s.low).toFixed(0)}% below what was put in`;
  return how === 'once'
    ? `The lowest point on the way: ${rupees(ONCE)} put in on ${fmtDate(s.start)} stood at ${rupees(ONCE * (1 + s.low / 100))} on ${fmtDate(s.lowDate)}, ${down}.`
    : `The lowest point on the way, after a year or more of payments: a SIP begun in ${month(s.start)} had put in ${rupees(MONTHLY * s.lowPaid)} by ${fmtDate(s.lowDate)} and stood at ${rupees(MONTHLY * s.lowPaid * (1 + s.low / 100))}, ${down}.`;
}

function Averaged({ a, since }: { a: AverageFund; since?: string }) {
  return (
    <p>The average of {similarName(a)} is money spread evenly over all of them, evened out each week: the {a.funds} open now{a.closed ? `, and ${a.closed} that ${a.closed === 1 ? 'has' : 'have'} closed or merged, for as long as ${a.closed === 1 ? 'it was' : 'they were'} open` : ''}.
      {' '}Leaving closed funds out would make the average look better than it was. {since ? `It starts in ${month(since)}${since < '2018-08' ? ', because funds that closed earlier have no category on file' : ''}.` : ''}</p>
  );
}

// ── your own SIP ─────────────────────────────────────────────────────────────

export function MySipCard({ f, needs }: { f: FundDetail; needs: number }) {
  const average = usable(f.average), nifty = usable(f.nifty);
  const starts = useMemo(() => startMonths(f.weekly), [f.weekly]);
  const [amount, setAmount] = useState<number | null>(MONTHLY);
  const [start, setStart] = useState(starts[Math.min(35, starts.length - 1)] ?? '');
  const s = useMemo(() => (amount && start ? mySip(f.weekly, amount, start, average, nifty) : null), [f.weekly, amount, start, average, nifty]);
  if (starts.length < 2) return null;
  const similar = average ? similarName(average) : '';
  const rows = s ? [
    { name: 'This fund', w: s.fund }, ...(s.average ? [{ name: `Average of ${similar}`, w: s.average }] : []), ...(s.nifty ? [{ name: 'NIFTY 50 index funds', w: s.nifty }] : []),
  ] : [];
  const columns: Column<{ name: string; w: Worth }>[] = [
    { key: 'name', label: 'The same SIP in', cell: r => <strong>{r.name}</strong> },
    { key: 'worth', label: 'Worth now', num: true, cell: r => rupees(r.w.worth) },
    { key: 'yearly', label: 'A year', num: true, cell: r => (r.w.yearly === null ? 'Too soon' : yearly(r.w.yearly)) },
  ];
  const gap = f.regular?.gap_3y ?? f.regular?.gap_1y ?? null;
  return (
    <Card className="fh">
      <SectionHeader title="Already have a SIP in it?" sub={average || nifty ? 'A return on its own can’t say whether the fund did well or the whole market did. The same payments elsewhere can.' : 'What the payments would have become. This kind mixes funds too different to average, so we have nothing fair to put beside it.'} />
      <div className="fh-mine">
        <RupeeInput label="Amount a month" value={amount} onChange={setAmount} max={1e8} />
        <Select label="First payment" value={start} onChange={setStart} options={starts.map(m => ({ id: m, label: month(m) }))} />
      </div>
      {s ? (
        <>
          <p className="fh-lead" role="status">You would have put in <strong>{rupees(s.put)}</strong> in {s.paid} {s.paid === 1 ? 'payment' : 'payments'}, and it would be worth <strong>{rupees(s.fund.worth)}</strong> on {fmtDate(s.to)}.</p>
          <Table caption="The same payments in this fund and in what it is compared with" columns={columns} rows={rows} rowKey={r => r.name} />
          <ul className="fh-points">{readSip(s, similar, needs).map(t => <li key={t}>{t}</li>)}</ul>
          {average && !s.average ? <p className="nx-note">Our average starts in {month(from(f, average))}, later than this SIP, so there is nothing fair to put beside it.</p> : null}
        </>
      ) : <p className="nx-note">Enter an amount to see how it would have done.</p>}
      <p className="nx-note">Your statement will differ a little: payment days, missed months and step-ups aren’t known here. Apps call the yearly figure XIRR.{gap !== null && gap >= 0.05 ? ` If yours is the regular plan, expect about ${gap.toFixed(1)} points a year less.` : ''}</p>
      <LessonLink id="checking" ask="Wondering whether to keep it?" />
    </Card>
  );
}
