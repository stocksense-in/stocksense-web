'use client';
// After the date of a retirement goal: what the sum could pay a month and for how long, and what that says about the mix.
// The sums are in lib/spending.ts; the plan itself is not changed by anything here.
import { useMemo, useState } from 'react';
import { INFLATION, PLANNER, type Risk } from '@/lib/goals';
import { LASTS, payFrom, spending } from '@/lib/spending';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { percent, rupees } from '../plan/basics';
import { about } from './FollowSheets';

/** `sum` in today's money, so the amounts are too: a rupee on the date and a rupee of spending have lost the same by then. */
export function Spending({ sum, risk }: { sum: number; risk: Risk }) {
  const [kept, setKept] = useState<'out' | 'in'>('out');
  const all = useMemo(() => LASTS.map(years => ({
    years, out: [false, true].map(bad => spending(years, null, bad, PLANNER)), in: [false, true].map(bad => spending(years, risk, bad, PLANNER)),
  })), [risk]);
  if (!(sum > 0)) return null;
  const mid = all[1], shares = Math.round(mid.in[0].mix.equity * 20) * 5, rows = all.map(a => ({ years: a.years, normal: payFrom(sum, a[kept][0]), bad: payFrom(sum, a[kept][1]) }));
  const [first, badly] = mid.out.map(s => payFrom(sum, s));
  return (
    <section className="gl-spend">
      <h3>How long could it last?</h3>
      <p>Over {mid.years} years, {about(sum)} in today’s money could pay about <strong className="nx-num">{rupees(first)}</strong> a month, or {rupees(badly)} in a bad stretch. Then it is used up.</p>
      <div className="gl-spend-pick"><Segmented label="Where the money is kept while you spend it" value={kept} onChange={setKept} options={[{ id: 'out', label: 'All in bonds' }, { id: 'in', label: 'Part in shares' }]} /></div>
      <Table caption={`What it could pay a month, in today’s money, ${kept === 'out' ? 'all in bonds' : 'with later years’ money partly in shares'}`} rows={rows} rowKey={r => String(r.years)} columns={[
        { key: 'years', label: 'To last', cell: r => `${r.years} years` },
        { key: 'normal', label: 'As planned', num: true, cell: r => rupees(r.normal) },
        { key: 'bad', label: 'Bad stretch', num: true, cell: r => rupees(r.bad) },
      ]} />
      <p><strong>What this says about the mix.</strong> The plan has everything out of shares by the date, as if you’d spend it all that day. But only about {percent(mid.in[0].soon)} of it is for your first three years. By the rule used for all your goals, about {shares}% could still be in shares on the date, and less each year after.</p>
      <p>That pays more in both columns, with two catches. The sum you reach by the date is less sure. And a fall in your first years of spending hurts most, because you’d be selling low to live. The plan doesn’t do this for you. If you choose to, stop at about {shares}%, or at what you still have there if that is less, when its later steps out of shares come.</p>
      <Disclosure summary="What this assumes">
        <ul className="pl-bullets">
          <li>The goal is reached in full. If it ends lower, every amount here is lower by the same part.</li>
          <li>The amount rises {percent(INFLATION)} a year, as we take prices to. Nothing is left at the end, and nobody knows how many years they’ll need.</li>
          <li>Returns are the planning rates, or a bad stretch for each month’s money. {kept === 'in' ? 'Each month’s money is treated as a goal of its own: none in shares once it is under three years away.' : 'Bonds earn little more than prices rise, so most of each amount is your own money coming back.'}</li>
          <li>No pension, provident fund, rent or other income is counted, and no tax or fund costs.</li>
          <li>Our records can test 15 years of spending, not 25. From 51 starting months since 2007, which mostly overlap, the amount for a bad stretch lasted in all or nearly all. The amount “as planned” ran out early in more than a third of them.</li>
        </ul>
      </Disclosure>
    </section>
  );
}
