'use client';
// On the profile: how its amount stands beside the goals, and the way to the one place that has all of it.
import { useState } from 'react';
import { useMoney } from '@/lib/moneyStore';
import { MoneySheet } from '../money/MoneySheet';
import { Button } from '../../ui/Button';
import { rupees } from '../plan/basics';

export function MoneyLine() {
  const { known, month: m, now: n, capital } = useMoney();
  const [open, setOpen] = useState(false);
  if (!known) return null;
  const inGoals = capital !== null && n.rest !== null && n.goals > 0 ? Math.max(0, capital - n.rest) : 0;
  return (
    <div className="pf-used">
      <p>{n.ask && n.goals > 0 ? `Your goals hold ${rupees(n.goals)}. Is the amount here part of that? ` : inGoals > 0 ? `${inGoals === capital ? 'All' : rupees(inGoals)} of the amount here is in your goals already. ` : ''}
        {m.budget === null ? '' : `You can put away ${rupees(m.budget)} a month${m.asked > 0 ? `, and your goals ask for ${rupees(m.asked)}` : ''}.`}</p>
      <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>See your money</Button>
      <MoneySheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
