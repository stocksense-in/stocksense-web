// The emergency fund's first mark, one month of expenses: how far off it is, what it covers, and that the fund goes on to six.
// Nothing once the fund is full. It shows progress and moves no money (decision 85). Used by Money to invest and by an emergency goal.
import type { ReactNode } from 'react';
import { firstMark, howLong, monthsToFill, type FirstMark as Mark, type Rates } from '@/lib/firstMark';
import { INFLATION, RATES } from '@/lib/goals';
import { EMERGENCY_MONTHS } from '@/lib/invest';
import { ASSET, rupees } from './basics';

export const FUND_RATES: Rates = { prices: INFLATION, earns: RATES.debt };
const months = (n: number) => `${n} month${n === 1 ? '' : 's'}`;

function title(m: Mark, once: boolean): string {
  if (!m.reached) return `First mark: one month of expenses, ${rupees(m.need)}`;
  return `First mark reached: ${once ? 'with this you have' : 'you have'} ${m.held > 1 ? `about ${months(m.held)}` : 'one month'} of expenses set aside`;
}

export function FirstMark({ expenses, saved, monthly, budgeted, all, children }: {
  expenses: number; /** Set aside, with a one-time amount already counted. */ saved: number;
  /** What goes to the fund each month; without it the money goes in once. */ monthly?: number;
  /** `monthly` is all they said they can invest, less than the goal asks for. */ budgeted?: boolean;
  /** All they put in a month, when only a part of it goes to the fund. */ all?: number; /** How the full fund goes on from here. */ children?: ReactNode;
}) {
  const once = monthly === undefined, m = firstMark(expenses, saved, monthly ?? 0, FUND_RATES), have = saved / Math.max(1, expenses);
  const sooner = !m.reached && all && all > (monthly ?? 0) ? monthsToFill(m.need, saved, all, FUND_RATES) : null;
  if (have >= EMERGENCY_MONTHS) return null;
  return (
    <section className="pl-mark">
      <h3>{title(m, once)}</h3>
      <div className="pl-cells" aria-hidden="true">{Array.from({ length: EMERGENCY_MONTHS }, (_, i) => <i key={i}><b style={{ width: `${Math.min(1, Math.max(0, have - i)) * 100}%`, background: ASSET.emergency.color }} /></i>)}</div>
      {m.reached ? null : once ? <p>With this you have {rupees(saved)} of it. {rupees(m.need - saved)} more and you’re there.</p>
        : m.months !== null ? <p>At {budgeted ? 'the ' : ''}{rupees(monthly)} a month{budgeted ? ' you can invest,' : ''} you’re there in about {howLong(m.months)}{saved > 0 ? `, counting the ${rupees(saved)} you have` : ''}.{sooner !== null && m.months - sooner >= 3 ? ` If you’d rather be there sooner, all ${rupees(all!)} a month takes about ${howLong(sooner)}.` : ''}</p> : null}
      <p>{m.reached ? 'That covers' : 'It covers'} a late salary, a repair or a doctor’s bill without borrowing on a card. Finding a new job can take longer, so keep going to {EMERGENCY_MONTHS} months.</p>
      {children}
    </section>
  );
}
