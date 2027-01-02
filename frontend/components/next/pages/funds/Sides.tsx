'use client';
// Two or three funds over the dates they share (/funds?compare=…). No total and no winner: each line says what one fund did,
// and the first lines say when a comparison isn't a fair one. The arithmetic is in lib/held.ts.
import { Link } from '../../ui/Link';
import { fundHref } from '@/lib/addresses';
import { useMemo, useRef, useState } from 'react';
import { api, fmtRupees } from '@/lib/api';
import { inStep, type Side, stepWords, together } from '@/lib/held';
import { fmtDate, type FundDetail, type FundSummary, kindOf, MAX_SIDES, oneOffNote, pct, RANGES } from '@/lib/mf';
import { IconButton } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { LineChart } from '../../ui/LineChart';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { type Column, Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { Picker } from '../checkup/Picker';
import { minus } from './shared';
import '../checkup.css'; // the search box's list
import '../compare.css'; // the chosen ones, as on the page that compares companies

export type Got = FundDetail | 'unknown' | null | undefined;
const START = 10_000;
const COLORS = ['var(--nx-s1)', 'var(--nx-s2)', 'var(--nx-s3)'];
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const figure = (v: number | null, digits = 1) => (v === null ? '–' : minus(pct(v, digits)));
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Five years from today leave out the crash of 2020, so a fund that fell further before the dates shown says so. */
const deeper = (f: FundDetail, s: Side) => f.max_drawdown !== null && f.max_drawdown < s.fall - 3;
const find = (words: string, signal: AbortSignal) => api.mfFunds({ q: words, limit: 8, sort: 'name' }, signal).then(r => r && r.funds);

export function Sides({ codes, got, retry, go }: { codes: number[]; got: Record<number, Got>; retry: () => void; go: (codes: number[]) => void }) {
  const [round, setRound] = useState(0);
  const [again, setAgain] = useState('');
  const [said, setSaid] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const all = codes.map(c => got[c]);
  const funds = all.filter((f): f is FundDetail => !!f && f !== 'unknown');
  const waiting = all.some(f => f === undefined);
  return (
    <div className="nx-stack cmp fp">
      <Card aria-labelledby="fs-pick">
        <h2 id="fs-pick" ref={heading} tabIndex={-1} className="nx-sr">Funds side by side</h2>
        <p className="nx-sr" role="status">{said}</p>
        <div className="cmp-choose">
          {codes.length ? (
            <ul className="cmp-chosen">
              {codes.map((c, i) => {
                const f = got[c], name = f && f !== 'unknown' ? f.name : `Fund ${c}`;
                return (
                  <li key={c} data-n={i + 1}>
                    <div>
                      {f && f !== 'unknown' ? <><Link href={fundHref(f)} scroll={false} className="cmp-name">{f.name}</Link><p className="nx-item-sub">{f.category}</p></>
                        : f === undefined ? <><Skeleton w={160} h={20} /><Skeleton w={90} h={16} /></>
                        : <><p className="cmp-name">{name}</p><p className="cmp-problem">{f === null ? 'This fund didn’t load.' : 'We don’t have this fund. It may have closed.'}</p></>}
                    </div>
                    <IconButton icon="close" label={`Remove ${name}`} onClick={() => { go(codes.filter(x => x !== c)); setSaid(`${name} removed`); heading.current?.focus({ preventScroll: true }); }} />
                  </li>
                );
              })}
            </ul>
          ) : null}
          {codes.length >= MAX_SIDES ? <p className="nx-note">Three is the most that can be read side by side. Remove one to try another.</p> : (
            <div className="cmp-find">
              <Picker<FundSummary> key={round} label={codes.length ? 'Add another fund' : 'First fund'} placeholder="Name on your app or statement" min={2} load={find} name={f => f.name} picked={null}
                hint={again ? `${again} is already here.` : undefined}
                onPick={f => { if (!f) return; if (codes.includes(f.code)) setAgain(f.name); else { setAgain(''); go([...codes, f.code]); setSaid(`${f.name} added`); } setRound(r => r + 1); }}
                row={f => <><span className="nx-clip">{f.name}</span><small>{f.category}</small></>} />
            </div>
          )}
        </div>
      </Card>
      {all.includes(null) && !waiting ? <Card><ErrorState title={funds.length ? 'One of the funds didn’t load' : 'The funds didn’t load'} onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState></Card> : null}
      {waiting && codes.length > 1 ? <Card><Loading what="the funds"><Skeleton w="50%" h={22} /><div className="fd-gap"><Skeleton h={260} /></div></Loading></Card>
        : funds.length > 1 ? <Beside key={funds.map(f => f.code).join()} funds={funds} />
        : codes.length < 2 ? <p className="nx-note">{codes.length ? 'Add one more fund to see them over the same dates. Two of the same kind make the fairest comparison.' : 'Add two or three funds to see them over the same dates.'}</p> : null}
    </div>
  );
}

function Beside({ funds }: { funds: FundDetail[] }) {
  const [range, setRange] = useState('5y');
  const years = RANGES.find(r => r.key === range)?.years ?? null;
  const t = useMemo(() => together(funds.map(f => f.weekly), years), [funds, years]);
  const everything = useMemo(() => together(funds.map(f => f.weekly), null), [funds]);
  const series = useMemo(() => t?.values.map((v, i) => ({ label: funds[i].name, values: v.map(x => x * START), color: COLORS[i] })) ?? [], [t, funds]);
  if (!t || !everything) return <Card><p>These funds have no dates in common, so they can’t be compared.</p></Card>;

  const kinds = [...new Set(funds.map(f => f.category))], broad = [...new Set(funds.map(kindOf))];
  const newest = funds.reduce((a, b) => (b.history_from > a.history_from ? b : a));
  const rows = funds.map((f, i) => ({ f, i, s: t.sides[i] }));
  type Row = { f: FundDetail; i: number; s: Side };
  const three = t.sides.every(s => s.low3 !== null) && t.years > 4;
  const columns: Column<Row>[] = [
    { key: 'name', label: 'Fund', cell: r => <span className="cmp-tag" data-n={r.i + 1}>{r.f.name}</span> },
    { key: 'worth', label: `${rupees(START)} became`, num: true, cell: r => <strong>{rupees(START * r.s.worth)}</strong> },
    { key: 'yearly', label: 'A year', num: true, cell: r => figure(r.s.yearly) },
    { key: 'fall', label: 'Worst fall', num: true, cell: r => <>{r.s.fall < -0.05 ? <>{figure(r.s.fall, r.s.fall > -1 ? 1 : 0)}<small>{month(r.s.fallFrom)} to {month(r.s.fallTo)}</small></> : 'None'}{deeper(r.f, r.s) ? <small>{figure(r.f.max_drawdown, 0)} before these dates</small> : null}</> },
    { key: 'swing', label: 'Swings a year', num: true, cell: r => figure(r.s.swing) },
    ...(three ? [{ key: 'three', label: 'Any 3 years', num: true, cell: (r: Row) => <>{figure(r.s.low3)} to {figure(r.s.high3)}<small>a year</small></> }] : []),
    { key: 'min', label: 'One-time minimum', num: true, cell: r => (r.f.min_investment === null ? 'Not known' : rupees(r.f.min_investment)) },
  ];
  const pairs = funds.flatMap((a, i) => funds.slice(i + 1).map((b, k) => ({ a, b, r: inStep(everything.values[i], everything.values[i + 1 + k]) })));
  return (
    <>
      <Card aria-labelledby="fs-same">
        <SectionHeader id="fs-same" title="Over the same dates" sub={`${rupees(START)} in each on ${fmtDate(t.dates[0])}, up to ${fmtDate(t.dates[t.dates.length - 1])}.`}
          action={<Segmented label="How far back" value={range} onChange={setRange} options={RANGES.map(r => ({ id: r.key, label: r.label, name: r.years ? `${r.years} ${r.years === 1 ? 'year' : 'years'}` : 'Every date they share' }))} />} />
        {kinds.length > 1 ? <p className="fs-fair">{broad.length > 1
          ? `These are different kinds of fund: ${kinds.join(', ')}. The one that earned more also took a different risk, so the figures say what each did, not which to choose.`
          : `These funds have different jobs: ${kinds.join(', ')}. Read the return and the worst fall together.`}</p> : null}
        {!t.whole ? <p className="fs-fair">They share only {t.years < 1 ? 'months' : `${t.years.toFixed(1)} years`}, because {newest.name} is the newest here. {t.years < 5 ? 'That is short for judging a fund.' : ''}</p> : null}
        {funds.filter(f => f.one_off && f.one_off.date >= t.dates[0]).map(f => <p key={f.code} className="fs-fair">{f.name}: {oneOffNote(f)}</p>)}
        <LineChart x={t.dates} series={series} height={300} format={rupees} formatAxis={v => fmtRupees(v, 0)} reference={{ value: START, label: 'Put in' }}
          formatX={(v, place) => (place === 'tip' ? fmtDate(String(v)) : month(String(v)))}
          summary={`${rupees(START)} from ${fmtDate(t.dates[0])}: ${rows.map(r => `${r.f.name} ${rupees(START * r.s.worth)}`).join(', ')}.`} />
        <div className="fd-gap fs-table"><Table caption="What each fund did over the same dates" columns={columns} rows={rows} rowKey={r => String(r.f.code)} /></div>
        <p className="nx-note fd-gap">Change the dates above: a fund that leads over one stretch often trails over another. Past returns say what happened, not what will.</p>
      </Card>
      <Card aria-labelledby="fs-both">
        <SectionHeader id="fs-both" title="Would holding both spread your money?" />
        <ul className="fh-points">
          {pairs.map(p => <li key={`${p.a.code}-${p.b.code}`}>{p.r === null ? <>{p.a.name} and {p.b.name}: they share under two years, too little to say.</> : <><strong>{p.a.name}</strong> and <strong>{p.b.name}</strong> {stepWords(p.r)}</>}</li>)}
        </ul>
        <p className="nx-note fd-gap">This comes from how their prices moved, week by week, since {month(everything.dates[0])}. We don’t have what funds hold, so we can’t count the companies they share. Each fund company lists its holdings every month.</p>
      </Card>
      <Card>
        <Disclosure summary="How this works">
          <p>Every figure uses only the dates all of these funds have, so an older fund gets no credit, and no blame, for years the others weren’t there. Figures on a fund’s own page use its own dates and can differ.</p>
          <p>Swings a year is how far the value usually moves in a year, up or down. Any 3 years is the lowest and highest return a year over every three-year stretch inside these dates.</p>
          <p>Values are from AMFI, for the direct plan with the growth option, after the fund’s cost. We don’t have yearly costs yet, so they aren’t compared here. The minimum is AMFI’s, for a one-time purchase; a SIP can often start lower.</p>
        </Disclosure>
      </Card>
    </>
  );
}
