'use client';
import Link from 'next/link';
import type { ThemeCompany } from '@/lib/api';
import { inCompanies } from '@/lib/goals';
import { yearsFor } from '@/lib/invest';
import { pageHref, PATHS } from '@/lib/nav';
import { defaultProfile, HORIZONS, MIN_POSITION, RISK_ANSWERS, RISKS, RULES, sizing, type Horizon, type Risk } from '@/lib/profile';
import { sizeOf } from '@/lib/screens';
import { moneyAnswer, type MoneyAnswer } from '@/lib/themes';
import { Card, SectionHeader } from '../../ui/Card';
import { RupeeInput, Select } from '../../ui/Field';

export interface Asked { amount: number | null; horizon: Horizon; risk: Risk }
const MOST = 1e9;

/** What the plan and the picks would put in one small company, for these answers. Null without an amount. */
export function answerFor({ amount, horizon, risk }: Asked, members: ThemeCompany[]): MoneyAnswer | null {
  if (!amount || amount <= 0) return null;
  const years = yearsFor(horizon), rules = RULES[risk], plan = inCompanies(amount, years, risk);
  const small = members.filter(m => sizeOf(m.stock.market_cap) === 'small');
  return moneyAnswer({ amount, plan, each: sizing({ ...defaultProfile(), horizon, risk, capital: plan.rupees }), rules, least: MIN_POSITION, from: plan.why === 'size' ? holdsFrom(years, risk) : null,
    small: small.length, tooSmall: small.filter(m => (m.stock.market_cap ?? 0) < rules.minCap).length });
}

/** The first amount, to the nearest ₹1,000, for which a plan holds any company. */
function holdsFrom(years: number, risk: Risk): number | null {
  for (let a = 1_000; a <= 1_000_000; a += 1_000) if (inCompanies(a, years, risk).rupees > 0) return a;
  return null;
}

/** "How much of my money could one of these be?", answered by the rules the rest of the site uses. Nothing here is saved. */
export function Money({ asked, onChange, answer }: { asked: Asked; onChange: (a: Asked) => void; answer: MoneyAnswer | null }) {
  return (
    <Card aria-labelledby="th-money">
      <SectionHeader id="th-money" title="How much of your money could one small company be?" sub="By the same rules as your plan. Nothing you type here is saved." />
      <div className="th-ask">
        <RupeeInput label="All the money you’re investing" value={asked.amount} max={MOST} placeholder="20,000" onChange={amount => onChange({ ...asked, amount })} />
        <Select label="When might you need it?" options={HORIZONS.map(h => ({ id: h.id, label: h.id === '5y' ? 'In 5 years or later' : `In about ${h.label}` }))} value={asked.horizon} onChange={horizon => onChange({ ...asked, horizon })} />
        <Select label="If shares fell by a third, you’d" options={RISKS.map(r => ({ id: r, label: RISK_ANSWERS[r].answer }))} value={asked.risk} onChange={risk => onChange({ ...asked, risk })} />
      </div>
      <div className="th-answer" aria-live="polite">
        {answer ? <><h3>{answer.head}</h3>{answer.text.map(t => <p key={t}>{t}</p>)}</> : <p>Type an amount to see. Count only money that’s left after an emergency fund.</p>}
      </div>
      <p className="nx-note">You can still learn how these shares behave without money: <Link className="nx-text-link" href={PATHS.paper}>practise</Link> with one of them for a few months. <Link className="nx-text-link" href={pageHref('invest')}>See a whole plan</Link> for an amount.</p>
    </Card>
  );
}
