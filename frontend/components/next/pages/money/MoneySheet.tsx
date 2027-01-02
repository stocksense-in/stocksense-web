'use client';
// The one place to change what someone can put away and what they have. Every page that asks for either starts from these.
import { useState } from 'react';
import { setAside } from '@/lib/goalBook';
import { unsettle, type Answer } from '@/lib/money';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { RupeeInput } from '../../ui/Field';
import { Sideways } from '../../ui/Sideways';
import { toast } from '../../ui/Toast';
import { Skeleton } from '../../ui/State';
import { Choice, rupees } from '../plan/basics';
import { goalName, MOST } from './parts';
import { useWhole } from './useWhole';

export function MoneySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title="Your money"><Body onClose={onClose} /></Dialog>;
}

function Body({ onClose }: { onClose: () => void }) {
  const money = useWhole();
  const { month: kept, now: n, goals, capital, whole } = money;
  const [typedMonthly, setMonthly] = useState<number | null | undefined>(undefined);
  const [typedRest, setRest] = useState<number | null | undefined>(undefined);
  const [answer, setAnswer] = useState<Answer['id'] | undefined>(undefined);

  const monthly = typedMonthly === undefined ? kept.budget : typedMonthly;
  const chosen = n.ask?.answers.find(a => a.id === answer);
  const rest = typedRest === undefined ? chosen?.rest ?? n.rest : typedRest;
  const m = money.monthOf({ ...money.current(), goals, monthlyBudget: monthly && monthly > 0 ? monthly : null });
  const w = whole && money.wholeIf(rest), listed = w ? w.free - w.invest.away : 0;
  const total = w ? w.total : n.safety + n.goals + (rest ?? 0);
  const say: Record<Answer['id'], string> = {
    same: `Yes, it’s the same money. I have ${rupees(n.safety + n.goals + (n.ask?.answers.find(a => a.id === 'same')?.rest ?? 0))} in all`,
    apart: n.goals > 0 ? `No, it’s other money. I have ${rupees(n.safety + n.goals + (n.ask?.profile ?? 0))} in all` : `${rupees(n.ask?.profile ?? 0)}, as in my profile`,
    before: `${rupees(n.ask?.answers.find(a => a.id === 'before')?.rest ?? 0)}, as I said here before`,
  };

  const save = () => {
    if (typedMonthly !== undefined) money.setMonthly(typedMonthly);
    if (typedRest === null) { if (capital === null) money.update(unsettle(money.current())); }
    else if (typedRest !== undefined) money.setRest(typedRest);
    else if (chosen) { if (chosen.id === 'before') money.setRest(chosen.rest); else money.choose(chosen.rest); }
    onClose();
    if (typedMonthly !== undefined || typedRest !== undefined || chosen) toast('Saved. Every page uses it now');
  };

  return (
    <form className="nx-stack pl-sheet" onSubmit={e => { e.preventDefault(); save(); }}>
      {n.ask ? (
        <div>
          <h3 id="mo-ask">{n.goals > 0 ? `Your profile has ${rupees(n.ask.profile)} to invest, and your goals hold ${rupees(n.goals)}${n.safety > 0 ? ' beside the emergency fund' : ''}. Is it the same money?` : 'You gave two amounts. Which is right?'}</h3>
          <Choice labelledBy="mo-ask" value={answer} onChange={a => { setAnswer(a); setRest(undefined); }} options={n.ask.answers.map(a => ({ id: a.id, label: say[a.id] }))} />
        </div>
      ) : null}
      <RupeeInput label="You can put away each month" value={monthly} onChange={setMonthly} max={MOST} hint="After rent, bills and loan payments. Leave it empty if you’d rather not say." />
      <RupeeInput label="You have now, in no goal" value={rest} onChange={setRest} max={MOST}
        hint={`Leave out your emergency fund and what your goals hold.${typedRest && money.capital !== null && typedRest !== money.capital ? ` Your profile’s ${rupees(money.capital)} changes to this too.` : ''}`} />
      {goals.length ? (
        <div>
          <h3>Where it goes</h3>
          <Sideways label="Where it goes"><table className="nx-table mo-all"><caption className="nx-sr">What each goal gets each month, and what it has now</caption>
            <thead><tr><th scope="col">For</th><th scope="col">Each month</th><th scope="col">Now</th></tr></thead>
            <tbody>
              {m.parts.map(p => (
                <tr key={p.goal.id}><th scope="row">{goalName(p.goal)}</th><td className="nx-num">{rupees(p.gets)}{p.gets < p.need ? <small>of {rupees(p.need)}</small> : null}</td><td className="nx-num">{rupees(setAside(p.goal))}</td></tr>
              ))}
              <tr><th scope="row">Not in a goal</th><td className="nx-num">{m.budget === null ? '–' : rupees(m.left)}</td><td className="nx-num">{rest === null ? '–' : rupees(w ? w.invest.away : rest)}{w && rest && w.invest.away < rest ? <small>of {rupees(rest)}</small> : null}</td></tr>
              {listed >= 1 ? <tr><th scope="row">In What I own, in no goal</th><td className="nx-num">–</td><td className="nx-num">{rupees(listed)}</td></tr> : null}
            </tbody>
            <tfoot><tr><th scope="row">In all</th><td className="nx-num">{rupees(m.budget ?? m.asked)}</td><td className="nx-num">{whole === undefined ? <Skeleton w={70} /> : rupees(total)}</td></tr></tfoot>
          </table></Sideways>
        </div>
      ) : null}
      {m.short > 0 ? <p className="nx-note">When there isn’t enough for all, the emergency fund comes first and then the goal you need soonest.</p> : null}
      {goals.filter(g => setAside(g) > 0).length > 1 ? <p className="nx-note">Each goal counts its own money. If two of them hold the same rupees, lower one. When you move money into a goal, lower what is in none.</p> : null}
      <p className="nx-note">{whole === null ? 'Some prices didn’t load, so What I own isn’t counted here. ' : w && w.list > 0 ? `What I own is counted once${w.least ? ': money that may be in it too isn’t added until you say, on A goal or on What I own' : ''}. ` : ''}All of this stays in this browser.</p>
      <div className="nx-row"><Button type="submit" variant="primary">Save</Button><Button onClick={onClose}>Cancel</Button></div>
    </form>
  );
}
