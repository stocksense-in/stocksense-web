'use client';
// Under the amount on Money to invest: when it isn't what they said elsewhere, or is in a goal already. It changes nothing by itself.
import type { ReactNode } from 'react';
import { unpromised } from '@/lib/money';
import type { Money } from '@/lib/moneyStore';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import type { Mode } from '@/lib/invest';
import { rupees } from '../plan/basics';
import '../money.css';

const LEAST = 100, WORTH = 500; // a month: less than this is a rounding left over from the goals, not a plan

export function MoneyHint({ money, mode, amount, saved, onUse, onSee }: {
  money: Money; mode: Mode; amount: number; /** The goal this plan was saved as: its own money isn't somebody else's. */ saved?: number; onUse: (v: number) => void; onSee: () => void;
}) {
  const { month: m, now: n, capital } = money, budget = m.budget;
  const note = (text: string, ...acts: ReactNode[]) => (
    <div className="pl-heed mo-hint" role="note"><Icon name="info" size={18} /><div><p>{text}</p><p className="nx-row">{acts}</p></div></div>
  );
  const see = <Button key="see" size="sm" aria-haspopup="dialog" onClick={onSee}>See your money</Button>;
  if (mode === 'once') {
    if (saved === undefined && n.ask && n.goals > 0 && amount === capital) return note(`Your goals hold ${rupees(n.goals)}. If this ${rupees(amount)} is the same money, it has its place already, and a new plan would count it twice.`, see);
    if (saved !== undefined || n.rest === null || n.goals === 0 || amount <= n.rest || amount !== capital) return null;
    return n.rest >= LEAST ? note(`${rupees(capital - n.rest)} of this is in your goals already, so ${rupees(n.rest)} is left to plan.`, <Button key="use" size="sm" onClick={() => onUse(Math.floor(n.rest!))}>Plan {rupees(n.rest)}</Button>, see)
      : note(`This ${rupees(amount)} is in your goals already. Planning it again would count it twice.`, see);
  }
  if (budget === null) return null;
  const free = unpromised(m, saved)!;
  if (amount <= budget && amount > free) {
    return note(free >= WORTH ? `Your goals ask for ${rupees(budget - free)} of the ${rupees(budget)} a month you can put away. ${rupees(free)} is left for a new plan.`
      : `Your goals already ask for ${free > 0 ? 'nearly ' : ''}all of the ${rupees(budget)} a month you can put away. A new plan would need more than that, or less for one of them.`,
      free >= WORTH ? <Button key="use" size="sm" onClick={() => onUse(Math.floor(free))}>Plan {rupees(free)}</Button> : null, see);
  }
  if (amount === budget || saved !== undefined) return null;
  return note(`You said before that you can put away ${rupees(budget)} a month.${amount < budget ? ' If this plan is only for a part of it, leave it as it is.' : ''}`,
    <Button key="use" size="sm" onClick={() => onUse(Math.floor(budget))}>Use {rupees(budget)} here</Button>,
    <Button key="set" size="sm" onClick={() => money.setMonthly(amount)}>Make it {rupees(amount)} everywhere</Button>);
}
