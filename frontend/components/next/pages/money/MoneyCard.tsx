'use client';
// "Where does my money go?" What someone can put away each month and what they have now, each over the same groups, so that it
// can be seen to add up. The sums are in lib/money.ts.
import { groupOf, type Group } from '@/lib/money';
import type { Money } from '@/lib/moneyStore';
import { setAside } from '@/lib/goalTrack';
import type { Goal } from '@/lib/goals';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { rupees } from '../plan/parts';
import { ORDER, WHERE } from './parts';

type Sums = Record<Group | 'free', number>;
const grouped = (parts: { goal: Goal; value: number }[], free: number): Sums =>
  parts.reduce((a, p) => ({ ...a, [groupOf(p.goal)]: a[groupOf(p.goal)] + p.value }), { safety: 0, dated: 0, long: 0, free });

function Spread({ sums }: { sums: Sums }) {
  const some = ORDER.filter(k => sums[k] > 0);
  if (!some.length) return null;
  return (
    <>
      <div className="pl-bar" aria-hidden="true">{some.map(k => <i key={k} className={k === 'free' ? 'mo-free' : undefined} style={{ flexGrow: sums[k], background: WHERE[k].color }} />)}</div>
      <ul className="mo-key">{some.map(k => <li key={k}><i aria-hidden="true" className={`mo-dot${k === 'free' ? ' mo-free' : ''}`} style={{ background: WHERE[k].color }} />{WHERE[k].name} <span className="nx-num">{rupees(sums[k])}</span></li>)}</ul>
    </>
  );
}

export function MoneyCard({ money: { goals, month: m, now: n }, onEdit, onFit }: { money: Money; onEdit: () => void; onFit: () => void }) {
  return (
    <Card aria-labelledby="mo-title" className="mo">
      <SectionHeader id="mo-title" title="Your money" action={<Button size="sm" aria-haspopup="dialog" onClick={onEdit}>{m.budget === null ? 'Say what you can put away' : 'See all or change'}</Button>} />
      <div className="mo-line">
        <p>{m.budget === null ? 'Your goals ask for, each month' : 'You can put away each month'} <strong className="nx-num">{rupees(m.budget ?? m.asked)}</strong></p>
        <Spread sums={grouped(m.parts.map(p => ({ goal: p.goal, value: p.gets })), m.left)} />
        {m.short > 0 ? (
          <button type="button" className="pl-heed mo-heed" aria-haspopup="dialog" onClick={onFit}><Icon name="alert" size={18} /><span>Your goals ask for {rupees(m.asked)}, which is {rupees(m.short)} more. <strong>See what would fit</strong></span></button>
        ) : null}
      </div>
      <div className="mo-line">
        <p>You have now <strong className="nx-num">{rupees(n.total)}</strong></p>
        <Spread sums={grouped(goals.map(goal => ({ goal, value: setAside(goal) })), n.rest ?? 0)} />
        {n.ask ? (
          <button type="button" className="pl-heed mo-heed" aria-haspopup="dialog" onClick={onEdit}><Icon name="info" size={18} /><span>Your profile has {rupees(n.ask.profile)} to invest. It isn’t counted here yet. <strong>{n.goals > 0 ? 'Is it in these goals already?' : 'Which amount is right?'}</strong></span></button>
        ) : null}
      </div>
    </Card>
  );
}
