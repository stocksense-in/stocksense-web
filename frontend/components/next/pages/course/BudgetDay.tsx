'use client';
// Under the lesson on taxes: what the Union Budget is, what it has done to the tax on shares and funds, what the market did on
// those days, and what someone with a plan does on the next. What is said goes by the day and by lib/rules.ts (lib/budgetSays.ts).
import { useEffect, useRef, useState } from 'react';
import { PAST, said } from '@/lib/budgetSays';
import days from '@/lib/data/budgetDays.json';
import { longDay, monthYear } from '@/lib/rulesWords';
import { TEXT_DAY, todayInIndia } from '@/lib/rules';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';

const signed = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;
const changes = days.days.map(d => d.change), { budget, other } = days;

export function BudgetDay() {
  const root = useRef<HTMLElement>(null);
  const [today, setToday] = useState(TEXT_DAY); // the page is drawn when the site is built; the day is the reader's once it is open
  useEffect(() => {
    const t = setTimeout(() => setToday(todayInIndia()), 0);
    // Opened by a link to it: unfolded, and in view.
    const show = () => {
      if (window.location.hash !== '#budget' || !root.current) return;
      const fold = root.current.querySelector('details'), head = root.current.querySelector('summary');
      if (fold) fold.open = true;
      head?.focus({ preventScroll: true });
      root.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    show();
    window.addEventListener('hashchange', show);
    return () => { clearTimeout(t); window.removeEventListener('hashchange', show); };
  }, []);
  const now = said(today);

  return (
    <section id="budget" ref={root} className="cp-budget">
      <Disclosure summary="The Union Budget: what it can change, and what to do that day">
        <p>{now.text}</p>
        {now.changes.map(c => (
          <div key={c.from}>
            <h3>From {longDay(c.from)}</h3>
            <ul>{c.lines.map(l => <li key={l.what}>{l.what}: <strong>{l.now}</strong>, {l.before} until then.</li>)}</ul>
          </div>
        ))}

        <h3>What it is</h3>
        <p>Once a year the finance minister tells Parliament what the government expects to earn and spend in the year from April. New tax rules come in a Bill on the same day. Parliament passes it some weeks later, and can still change it. After an election there can be a second Budget, in summer.</p>

        <h3>What it has done to tax on shares and funds</h3>
        <dl>{PAST.map(p => <div key={p.when}><dt>{p.when}</dt><dd>{p.what}</dd></div>)}</dl>
        <p>A sale keeps the rules of its own day. In 2024, a sale on 22 July was still taxed at the old rates.</p>

        <h3>What the market did on the day</h3>
        <p>We have prices for {budget.days} full Budgets, from {monthYear(days.days[0].day)} to {monthYear(days.days[days.days.length - 1].day)}. NIFTY 50, an index of 50 large companies, rose on {budget.up} of those days and fell on {budget.days - budget.up}. The changes ran from {signed(Math.min(...changes))} to {signed(Math.max(...changes))}. A typical one was {budget.typical}% up or down, against {other.typical}% on other days.</p>
        <p><strong>That says nothing about the next one.</strong> It is a handful of days, each with its own news.</p>
        <Disclosure summary="Each of those days">
          <Table caption="Change in NIFTY 50 on Budget days, from the close before" phone="scroll" rows={[...days.days].reverse()} rowKey={d => d.day}
            columns={[{ key: 'day', label: 'Budget', cell: d => longDay(d.day) }, { key: 'change', label: 'NIFTY 50', num: true, cell: d => signed(d.change) }]} />
          <p className="nx-note">Interim Budgets, the short ones before an election, aren’t counted.</p>
        </Disclosure>

        <h3>What to do that day</h3>
        <p><strong>If you have a plan, usually nothing.</strong> A SIP goes on as on any other day. A plan made for years doesn’t hang on one afternoon.</p>
        <ul>
          <li>Selling before the speech to avoid a tax needs two right guesses, on the rule and on the price.</li>
          <li>If you were going to sell anyway, read first what changes and from which day. It can be that same day.</li>
          <li>Read it on the government’s own pages, <a href="https://www.indiabudget.gov.in" target="_blank" rel="noopener noreferrer">indiabudget.gov.in<span className="nx-sr"> (opens in a new tab)</span></a> or <a href="https://www.pib.gov.in" target="_blank" rel="noopener noreferrer">pib.gov.in<span className="nx-sr"> (opens in a new tab)</span></a>, and not in a forwarded message.</li>
        </ul>
      </Disclosure>
    </section>
  );
}
