'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SectorOption } from '@/lib/api';
import { type Filters, typedNumber } from '@/lib/screens';
import { Disclosure } from '../../ui/Disclosure';
import { Input, Select, Switch } from '../../ui/Field';
import { Segmented } from '../../ui/Tabs';
import type { Typical } from './data';

/** A number that applies as it is typed, once the typing pauses for `wait` ms. */
function NumberFilter({ label, value, onCommit, min, max, wait, end, hint, problem }: {
  label: string; value: string; onCommit: (v: string) => void; min?: number; max?: number; wait: number; end?: string; hint: ReactNode; problem: string;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Follow the address (a chip removed, Back pressed) without disturbing half-typed text that means the same.
  if (value !== seen) {
    setSeen(value);
    if (typedNumber(text, min, max) !== value) setText(value);
  }
  const typed = typedNumber(text, min, max);
  const commit = (t: string) => {
    clearTimeout(timer.current);
    const n = typedNumber(t, min, max);
    if (n !== null && n !== value) onCommit(n);
  };
  return (
    <Input label={label} inputMode="decimal" value={text} placeholder="Any" hint={hint} error={typed === null ? problem : null}
      end={end ? <span className="nx-input-prefix" aria-hidden="true">{end}</span> : undefined}
      onChange={e => {
        const t = e.target.value;
        setText(t);
        clearTimeout(timer.current);
        if (wait) timer.current = setTimeout(() => commit(t), wait); else commit(t);
      }}
      onBlur={() => commit(text)} onKeyDown={e => { if (e.key === 'Enter') commit(text); }} />
  );
}

function Toggle({ title, on, onChange, children }: { title: string; on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <Switch checked={on} onChange={onChange} label={<>{title}<small className="sc-explain">{children}</small></>} />;
}

const counted = (label: string, n: number) => (n ? `${label} (${n} on)` : label);

/** Every filter, each with its explanation in view. `wait` is how long to let typing settle. */
export function FilterForm({ filters: f, onChange, sectors, typical, wait = 0 }: {
  filters: Filters; onChange: (patch: Partial<Filters>) => void; sectors: SectorOption[] | null | undefined; typical: Typical | null; wait?: number;
}) {
  const known = sectors?.some(s => s.code === f.sector);
  const usual = (v: string | undefined) => (v ? <> <strong>Typical for {typical?.group}: {v}.</strong></> : null);
  return (
    <div className="nx-stack sc-form">
      <Select label="Sector" value={f.sector} onChange={sector => onChange({ sector })} error={sectors === null ? 'The list of sectors didn’t load.' : null}
        options={[{ id: '', label: 'All sectors' }, ...(f.sector && !known ? [{ id: f.sector, label: f.sector }] : []), ...(sectors ?? []).map(s => ({ id: s.code, label: `${s.label} (${s.stocks})` }))]} />
      <div className="nx-field">
        <span className="nx-label">Company size</span>
        <Segmented label="Company size" value={f.cap || 'any'} onChange={v => onChange({ cap: v === 'any' ? '' : v })}
          options={[{ id: 'any', label: 'Any' }, { id: 'large', label: 'Large' }, { id: 'mid', label: 'Mid' }, { id: 'small', label: 'Small' }]} />
        <p className="nx-hint">Large is worth over ₹1 lakh crore, mid over ₹30,000 crore, small is the rest.</p>
      </div>
      <NumberFilter label="Score at least" value={f.min_score} onCommit={min_score => onChange({ min_score })} min={0} max={100} wait={wait} end="of 100"
        problem="Type a number from 0 to 100." hint="65 and up is Strong, 45 to 64 is Fair." />
      <NumberFilter label="P/E at most" value={f.max_pe} onCommit={max_pe => onChange({ max_pe })} min={0.01} wait={wait}
        problem="Type a number above 0, such as 25." hint={<>What you pay for each ₹1 of yearly profit.{usual(typical?.pe)}</>} />
      <NumberFilter label="Return on equity at least" value={f.min_roe} onCommit={min_roe => onChange({ min_roe })} wait={wait} end="%"
        problem="Type a number, such as 15." hint={<>Profit on every ₹100 of the owners’ money (ROE).{usual(typical?.roe)}</>} />
      <NumberFilter label="Debt at most" value={f.max_de} onCommit={max_de => onChange({ max_de })} min={0} wait={wait} end="× equity"
        problem="Type 0 or more, such as 0.5." hint={<>Borrowing for every ₹1 the owners have in (debt to equity).{usual(typical?.de)}</>} />
      <div>
        <Disclosure summary={counted('Ownership', Number(!!f.insiders) + Number(!!f.funds))}>
          <Toggle title="Owners buying" on={!!f.insiders} onChange={v => onChange({ insiders: v ? 'buying' : '' })}>Promoters and directors bought more of their own shares than they sold, over the past year.</Toggle>
          <Toggle title="Funds buying" on={!!f.funds} onChange={v => onChange({ funds: v ? 'buying' : '' })}>Foreign investors or mutual funds raised their stake by a point or more in the past year.</Toggle>
        </Disclosure>
        <Disclosure summary={counted('Warnings', Number(!!f.red_flags) + Number(!!f.pledges) + Number(!!f.watch))}>
          <Toggle title="No red flags" on={!!f.red_flags} onChange={v => onChange({ red_flags: v ? 'none' : '' })}>Leave out companies that reported a default, a forensic audit, an auditor resigning or similar in the past year.</Toggle>
          <Toggle title="Not under extra watch" on={!!f.watch} onChange={v => onChange({ watch: v ? 'none' : '' })}>Leave out shares NSE has under extra watch, trades for delivery only, or has suspended. They can be hard to sell.</Toggle>
          <Toggle title="No pledges" on={f.pledges === 'none'} onChange={v => onChange({ pledges: v ? 'none' : '' })}>Promoters have put up none of their shares as security for loans.</Toggle>
          <Toggle title="Pledges rising" on={f.pledges === 'rising'} onChange={v => onChange({ pledges: v ? 'rising' : '' })}>Promoters used more of their shares as loan security this year. Worth asking why.</Toggle>
        </Disclosure>
      </div>
    </div>
  );
}

