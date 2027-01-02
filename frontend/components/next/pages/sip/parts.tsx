'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Run } from '@/lib/firstSip';
import { loadHolidays } from '@/lib/holidays';
import { holiday } from '@/lib/market';
import { roughly } from '@/lib/invest';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { Choice, rupees } from '../plan/basics';

/** What every step gets: the rehearsal, a way to answer, and the way on and back. */
export interface StepProps { run: Run; set: (r: Partial<Run>) => void; onNext: () => void; onBack: () => void }

/** On every screen that looks like a place to buy: none of it is. */
export const Rehearsal = () => <Badge tone="brass">Rehearsal, no real money</Badge>;

/** An estimate years ahead, without the rupees it can't know. */
export const about = (v: number): string => rupees(roughly(v));
/** An amount taken away, with a minus that stays on its line. */
export const less = (v: number): string => `−\u2060${rupees(v)}`;
export const nth = (n: number): string => `${n}${n > 3 && n < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

const closed = (day: string): boolean => holiday(new Date(`${day}T06:00:00Z`)) !== null;
/** Days fund houses don't work, as far as the exchange's holidays tell. Asks the page to draw again once they are known. */
export function useShut(): (day: string) => boolean {
  const [, known] = useState(0);
  useEffect(() => { let on = true; loadHolidays().then(() => { if (on) known(n => n + 1); }); return () => { on = false; }; }, []);
  return closed;
}

/** One step: its question, what follows from the answer, and the button that stays in reach on a phone. */
export function Step({ title, sub, missing, next, onNext, onBack, children }: {
  title: string; sub?: ReactNode; /** What is still to be answered; null when they can go on. */ missing?: string | null;
  next: string; onNext: () => void; onBack: () => void; children: ReactNode;
}) {
  const [tried, setTried] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  /** Says what is missing and goes to it: the field that is wrong, or the first question without an answer. */
  const ask = () => {
    setTried(true);
    setTimeout(() => {
      const step = top.current?.parentElement, open = [...step?.querySelectorAll('[role="radiogroup"]') ?? []].find(g => !g.querySelector('[aria-checked="true"]'));
      (step?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? open?.querySelector<HTMLElement>('[tabindex="0"]'))?.focus();
    });
  };
  return (
    <Card className="nx-stack fs-step">
      <div className="fs-title" ref={top}><h2 id="sip-at" tabIndex={-1}>{title}</h2>{sub ? <p>{sub}</p> : null}</div>
      {children}
      <div className="fs-bar">
        {tried && missing ? <p className="fs-missing" role="alert"><Icon name="alert" size={16} />{missing}</p> : null}
        <Button variant="quiet" onClick={onBack}>Back</Button>
        <Button variant="primary" onClick={() => (missing ? ask() : onNext())}>{next}</Button>
      </div>
    </Card>
  );
}

/** A question with a few answers, and what follows from the one chosen. */
export function Ask<T extends string>({ title, sub, options, value, onChange, children }: {
  title: ReactNode; sub?: ReactNode; options: { id: T; label: ReactNode; about?: ReactNode }[]; value: T | undefined; onChange: (v: T) => void; children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="fs-ask">
      <h3 id={id}>{title}</h3>
      {sub ? <p className="nx-note">{sub}</p> : null}
      <Choice labelledBy={id} value={value} onChange={onChange} options={options.map(o => ({ id: o.id, label: o.about ? <span className="fo-option"><b>{o.label}</b><small>{o.about}</small></span> : <span className="fs-name">{o.label}</span> }))} />
      <div aria-live="polite">{value && children ? <div className="fs-follows">{children}</div> : null}</div>
    </section>
  );
}
