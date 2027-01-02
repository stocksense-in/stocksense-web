'use client';
// What would fit, when goals together ask for more a month than there is: one goal later or smaller, a part for each, more a
// month, or one after another. Nothing is changed until it is pressed, and then it can be undone. The sums are in lib/money.ts.
import { useState } from 'react';
import { updateGoal, withLess, type Goal } from '@/lib/goals';
import { firstMark, howLong } from '@/lib/firstMark';
import { EMERGENCY_MONTHS } from '@/lib/invest';
import { asToday, fixes, shareOut, type Fix, type Part } from '@/lib/money';
import { RULES } from '@/lib/moneyStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { toast } from '../../ui/Toast';
import { FUND_RATES } from '../plan/FirstMark';
import { rupees } from '../plan/basics';
import { goalName } from './parts';
import { useWhole } from './useWhole';

const SHOW = 3;
const about = (v: number) => rupees(Math.round(v / (v >= 100_000 ? 1000 : 100)) * (v >= 100_000 ? 1000 : 100));

export function FitSheet({ open, onClose, onEdit, onOpenGoal }: { open: boolean; onClose: () => void; onEdit: () => void; onOpenGoal: (id: number) => void }) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title="What would fit"><Body onClose={onClose} onEdit={onEdit} onOpenGoal={onOpenGoal} /></Dialog>;
}

function Body({ onClose, onEdit, onOpenGoal }: { onClose: () => void; onEdit: () => void; onOpenGoal: (id: number) => void }) {
  const { month: m, risk, day, current, update } = useWhole();
  const [all, setAll] = useState(false);
  const one = fixes(m, risk, day, RULES), each = shareOut(m, risk, day, RULES);
  const inYears = (years: number) => Number(day.slice(0, 4)) + Math.round(years);
  const byYear = (g: Goal) => (g.track ? Number(g.track.by.slice(0, 4)) : inYears(g.years));
  const asks = m.parts.filter(p => p.need > 0);
  const twice = asks.some((p, i) => asks.some((q, k) => k > i && q.need === p.need));

  const apply = (patches: { goal: Goal; patch: Partial<Goal> }[], said: string) => {
    update(patches.reduce((s, x) => updateGoal(s, x.goal.id, x.patch), current()));
    onClose();
    toast(said, { label: 'Undo', run: () => update(patches.reduce((s, { goal: g }) => updateGoal(s, g.id, { target: g.target, years: g.years }), current())) });
  };
  const patchOf = (f: Fix): Partial<Goal> => (f.aim === null ? { years: f.years! } : { target: f.aim });
  const inWordsOf = (f: Fix) => (f.aim === null ? `full by ${inYears(f.years!)}` : `${rupees(f.aim)} by ${byYear(f.goal)}`);

  /** What a goal that doesn't get all of it still reaches, in order of turn. */
  const still = ({ goal, need, gets }: Part) => {
    if (need === 0) return 'Nothing more needed';
    if (gets === need) return 'Covered in full';
    if (gets <= 0) return `Waits for its ${rupees(need)}`;
    const now = asToday(goal, day, RULES), { aim, years } = withLess(now, gets, goal.track?.risk ?? risk);
    const mark = goal.kind === 'emergency' ? firstMark(Math.round(now.target / EMERGENCY_MONTHS), now.saved, gets, FUND_RATES) : null;
    return `${rupees(need - gets)} short. ${mark?.months ? `The first month of expenses is there in about ${howLong(mark.months)}. ` : ''}This reaches about ${about(aim)} in today’s money by ${byYear(goal)}${years === null ? '' : `, or all of it by ${inYears(years)}`}.`;
  };

  const order = (
    <ul className="nx-list gl-order">{m.parts.map(p => <li key={p.goal.id}><span className="gl-name">{goalName(p.goal)}<small>{still(p)}</small></span><strong className="nx-num">{rupees(p.gets)}</strong></li>)}</ul>
  );
  if (m.short <= 0) return <p>Everything fits: your goals ask for {rupees(m.asked)} a month.</p>;
  return (
    <div className="nx-stack pl-sheet">
      <p className="nx-prose">Your goals ask for {rupees(m.asked)} a month and you can put away {rupees(m.budget ?? 0)}. Nothing is lost: any one of these makes it fit. Nothing changes until you press it.</p>
      {twice ? <p className="nx-note">Two goals ask for the same amount. If they are one plan saved twice, remove one of them.</p> : null}
      {one.length ? (
        <div>
          <h3>Change one goal, and the others stay as they are</h3>
          <ul className="nx-list mo-fixes">
            {one.slice(0, all ? undefined : SHOW).map(f => (
              <li key={f.goal.id}>
                <span className="gl-name">{goalName(f.goal)}<small>{rupees(f.room)} a month instead of {rupees(f.need)}{f.goal.track ? `: ${[f.years !== null && `all of it by about ${inYears(f.years)}`, f.aim !== null && `${about(f.aim)} by ${byYear(f.goal)}`].filter(Boolean).join(', or ')}. You follow this goal, so change its plan there.` : f.goal.kind === 'emergency' ? '. It fills more slowly.' : ''}</small></span>
                <span className="nx-row">
                  {f.goal.track ? <Button size="sm" onClick={() => { onClose(); onOpenGoal(f.goal.id); }}>Open {goalName(f.goal)}</Button> : (
                    <>
                      {f.years !== null ? <Button size="sm" onClick={() => apply([{ goal: f.goal, patch: { years: f.years! } }], `${goalName(f.goal)} moved to ${inYears(f.years!)}`)}>Move it from {byYear(f.goal)} to {inYears(f.years)}<span className="nx-sr">: {goalName(f.goal)}</span></Button> : null}
                      {f.aim !== null ? <Button size="sm" onClick={() => apply([{ goal: f.goal, patch: { target: f.aim! } }], `${goalName(f.goal)} now aims for ${rupees(f.aim!)}`)}>Aim for {rupees(f.aim)}, not {rupees(f.goal.target)}<span className="nx-sr">: {goalName(f.goal)}</span></Button> : null}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {one.length > SHOW && !all ? <Button variant="quiet" size="sm" onClick={() => setAll(true)}>See {one.length - SHOW} more</Button> : null}
        </div>
      ) : null}
      {each.length ? (
        <div>
          <h3>{one.length ? 'Or give every goal a part' : 'Give every goal a part'}</h3>
          <ul className="nx-list mo-share">{each.map(f => <li key={f.goal.id}><span className="gl-name">{goalName(f.goal)}<small>{inWordsOf(f)}</small></span><span className="nx-num">{rupees(f.room)}</span></li>)}</ul>
          {each.some(f => f.goal.track) ? <p className="nx-note">You follow {each.filter(f => f.goal.track).map(f => goalName(f.goal)).join(' and ')}, so change that plan where you follow it.</p>
            : <Button size="sm" onClick={() => apply(each.map(f => ({ goal: f.goal, patch: patchOf(f) })), 'Every goal gets a part')}>Change all {each.length} to this</Button>}
        </div>
      ) : null}
      <div>
        <h3>Or put away more</h3>
        <p className="nx-note">{rupees(m.asked)} a month pays for all of them. If that’s too much today, raising what you put in by 10% a year as you earn more closes part of the gap.</p>
        <Button size="sm" onClick={() => { onClose(); onEdit(); }}>Change what I can put away</Button>
      </div>
      {one.length || each.length ? <Disclosure summary="Or leave them, and go one after another">{order}</Disclosure> : <div><h3>Or go one after another</h3>{order}</div>}
    </div>
  );
}
