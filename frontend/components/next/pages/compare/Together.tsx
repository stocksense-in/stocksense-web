'use client';
import { useState } from 'react';
import { difference, sameDates } from '@/lib/compare';
import { lookCloser } from '@/lib/matches';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { LineChart } from '../../ui/LineChart';
import { Change } from '../../ui/Price';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';
import { useHistories, type Company } from './useCompare';

/** The answer first: what sets them apart, and any figure too unusual to take at face value. */
export function Difference({ companies }: { companies: Company[] }) {
  const odd = companies.flatMap(c => lookCloser(c.detail.stock, c.side.lender).map(text => ({ name: c.side.name, text })));
  return (
    <Card aria-labelledby="cmp-diff">
      <SectionHeader id="cmp-diff" title="What sets them apart" />
      {difference(companies.map(c => c.side)).map(s => <p key={s} className="cmp-diff">{s}</p>)}
      {odd.length ? <ul className="cmp-odd" aria-label="Worth a closer look">{odd.map(o => <li key={o.name + o.text}><Icon name="alert" size={16} /><span>{o.name}: {o.text[0].toLowerCase() + o.text.slice(1)}.</span></li>)}</ul> : null}
    </Card>
  );
}

const RANGES = [
  { id: '6mo', label: '6M', name: 'Six months' }, { id: '1y', label: '1Y', name: 'One year' }, { id: '5y', label: '5Y', name: 'Five years' },
] as const;
type Range = typeof RANGES[number]['id'];
const full = (t: string | number) => new Date(Number(t) * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const day = (t: string | number, place: 'axis' | 'tip') => (place === 'tip' ? full(t) : new Date(Number(t) * 1000).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }));
const whole = (v: number) => v.toFixed(0);
const COLORS = ['var(--nx-s1)', 'var(--nx-s2)', 'var(--nx-s3)'];

/** Prices over the same days, all starting at 100: the only way two share prices can be compared. */
export function PriceTogether({ companies }: { companies: Company[] }) {
  const [range, setRange] = useState<Range>('1y');
  const { histories, busy, retry } = useHistories(companies.map(c => c.side.symbol), range);
  const same = histories && sameDates(histories);
  const shown = same ? companies.flatMap((c, i) => (same.values[i] ? [{ c, values: same.values[i]!, color: COLORS[i] }] : [])) : [];
  const without = same ? companies.filter((_, i) => !same.values[i]).map(c => c.side.name) : [];
  const drawn = !!same && same.t.length > 1;
  const end = (vs: number[]) => vs[vs.length - 1] - 100;
  return (
    <Card aria-labelledby="cmp-move">
      <SectionHeader id="cmp-move" title="How has the price moved?" sub="Over the same days, each starting at 100. Dividends aren’t counted, and the past doesn’t say what comes next."
        action={<Segmented label="Period" value={range} onChange={setRange} options={RANGES.map(r => ({ ...r }))} />} />
      <div className="cmp-chart" aria-busy={busy}>
        {!same ? <Loading what="the prices"><Skeleton h={300} /></Loading>
          : !shown.length ? <ErrorState title="The price history didn’t load" onRetry={retry}>The figures above are not affected.</ErrorState>
          : !drawn ? <p className="nx-note">These companies have no trading days in common in this period. Try a longer one.</p> : (
            <>
              <LineChart height={300} x={same.t} series={shown.map(s => ({ label: s.c.side.name, values: s.values, color: s.color }))} format={v => v.toFixed(1)} formatAxis={whole} formatX={day}
                reference={{ value: 100, label: 'Start' }} summary={`Prices from ${full(same.t[0])}, each starting at 100. ${shown.map(s => `${s.c.side.name} ${end(s.values) < 0 ? 'down' : 'up'} ${Math.abs(end(s.values)).toFixed(1)}%`).join(', ')}`} />
              <ul className="cmp-ends" aria-label={`Since ${full(same.t[0])}`}>{shown.map(s => <li key={s.c.side.symbol}><span>{s.c.side.name}</span><Change pct={end(s.values)} digits={1} /></li>)}<li className="nx-note">since {full(same.t[0])}</li></ul>
              {same.late !== null ? <p className="nx-note">{companies[same.late].side.name} has prices only from {full(same.t[0])} in this period, so all of them start there.</p> : null}
            </>
          )}
        {without.length && shown.length ? <p className="nx-note">No price history for {without.join(' or ')}.</p> : null}
      </div>
    </Card>
  );
}
