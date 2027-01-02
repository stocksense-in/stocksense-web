'use client';
// "Is this the same money?" Goals and the list of What I own can hold the same rupees. Here each amount is in one place, they add up to the total,
// and somebody says which holdings are a goal's. The sums are in lib/whole.ts.
import { useState } from 'react';
import { claim, holdingKey, realHoldings, setAside } from '@/lib/goalBook';
import { updateGoal, type GoalsState } from '@/lib/goals';
import type { HoldingsState } from '@/lib/holdings';
import type { Money } from '@/lib/moneyStore';
import { pageHref } from '@/lib/nav';
import { CASH_KEY, listFrom, type Place, type Whole } from '@/lib/whole';
import type { Row } from '@/lib/worth';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { RupeeInput } from '../../ui/Field';
import { Link } from '../../ui/Link';
import { toast } from '../../ui/Toast';
import { rupees } from '../plan/basics';
import { goalName, MOST } from './parts';

interface Props { money: Money; whole: Whole; list: HoldingsState | null; rows: Row[] }

export function SameSheet({ open, onClose, ...p }: Props & { open: boolean; onClose: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const place = p.whole.places.find(x => x.goal.id === picked);
  const close = () => { setPicked(null); onClose(); };
  return (
    <Dialog kind="sheet" open={open} onClose={close} title={place ? `Where is the money for ${goalName(place.goal)}?` : 'Your money, counted once'}>
      {place ? <Which key={place.goal.id} place={place} {...p} onBack={() => setPicked(null)} /> : <All {...p} onPick={setPicked} onClose={close} />}
    </Dialog>
  );
}

/** Saves, with a way back. */
function useSay(money: Money) {
  return (next: GoalsState, said: string) => { const before = money.current(); money.update(next); toast(said, { label: 'Undo', run: () => money.update(before) }); };
}

function words(p: Place, listed: boolean): string {
  if (p.ask === 'same') return 'Is this in your list too? Until you say, we count it once.';
  if (p.ask === 'since') return 'You said this isn’t in your list, and you have added to the list since. Was any of that bought with it?';
  if (p.ask === 'rest') return `Its last update says ${rupees(setAside(p.goal))}. Is the rest somewhere else?`;
  const gone = p.missing.length ? ` No price yet for ${p.missing.join(', ')}.` : '';
  if (p.linked) return (p.away > 0 ? `${rupees(p.inList)} in your list, ${rupees(p.away)} somewhere else.` : 'All of it is in your list.') + gone;
  return listed && p.value > 0 ? 'Not in your list.' : '';
}

function All({ money, whole: w, list, onPick, onClose }: Props & { onPick: (id: number) => void; onClose: () => void }) {
  const say = useSay(money), from = listFrom(list), listed = w.list > 0;
  const looseIn = (v: GoalsState['looseIn']) => say({ ...money.current(), looseIn: v }, v === undefined ? 'We’ll ask again' : 'Saved. Every total uses it now');
  const spare = w.free - w.invest.away, said = money.state?.looseIn;
  return (
    <div className="nx-stack pl-sheet">
      {w.least ? <p className="nx-prose">A goal and your list can hold the same rupees. We count those once. Tell us which they are, and the total is exact.</p> : null}
      <ul className="nx-list mo-same">
        {w.places.filter(p => p.value > 0 || p.linked).map(p => (
          <li key={p.goal.id}>
            <span className="gl-name">{goalName(p.goal)}<small>{words(p, listed)}</small></span><strong className="nx-num">{rupees(p.value)}</strong>
            {listed ? (
              <span className="nx-row">
                <Button size="sm" onClick={() => onPick(p.goal.id)}>{p.ask ? 'Choose which' : 'Change'}<span className="nx-sr"> for {goalName(p.goal)}</span></Button>
                {p.ask === 'same' || p.ask === 'since' ? <Button size="sm" variant="quiet" onClick={() => say(updateGoal(claim(money.current(), p.goal.id, []), p.goal.id, { away: { rupees: 'all', from } }), `${goalName(p.goal)} is other money`)}>None of it<span className="nx-sr"> for {goalName(p.goal)}</span></Button> : null}
                {p.ask === 'rest' ? <Button size="sm" variant="quiet" onClick={() => say(updateGoal(money.current(), p.goal.id, { away: { rupees: 0, from } }), `${goalName(p.goal)} goes by your list`)}>No, that’s all<span className="nx-sr"> for {goalName(p.goal)}</span></Button> : null}
              </span>
            ) : null}
          </li>
        ))}
        {w.invest.ask || w.invest.away > 0 ? (
          <li>
            <span className="gl-name">To invest, in no goal<small>{w.invest.ask ? `You said you have ${rupees(w.invest.rupees)}. Is that in your list too${typeof said === 'number' ? ', now that you have added to it' : ''}? Until you say, we count it once.` : listed ? 'Not in your list.' : ''}</small></span>
            <strong className="nx-num">{w.invest.away > 0 ? rupees(w.invest.away) : ''}</strong>
            {w.invest.ask ? <span className="nx-row"><Button size="sm" onClick={() => looseIn('list')}>Yes, it’s in the list</Button><Button size="sm" variant="quiet" onClick={() => looseIn(from)}>No, it’s other money</Button></span> : null}
          </li>
        ) : null}
        {spare >= 1 ? (
          <li>
            <span className="gl-name">In your list, in no goal{said === 'list' && w.invest.rupees > 0 ? <small>Your {rupees(w.invest.rupees)} to invest is part of this.</small> : null}</span><strong className="nx-num">{rupees(spare)}</strong>
            {said === 'list' && w.invest.rupees > 0 ? <span className="nx-row"><Button size="sm" onClick={() => looseIn(undefined)}>Change</Button></span> : null}
          </li>
        ) : null}
        <li className="mo-sum"><span>{w.least ? 'In all, at least' : 'In all'}</span><strong className="nx-num">{rupees(w.total)}</strong></li>
      </ul>
      {money.now.ask ? <p className="nx-note">Your profile has {rupees(money.now.ask.profile)} to invest, and it isn’t counted yet. <Link className="nx-text-link" href={pageHref('goals')}>Say whether it’s in your goals</Link>.</p> : null}
      <p className="nx-note">Money for a goal that isn’t in your list counts the way that goal’s plan splits it, and an emergency fund as cash. Practice money is never counted. All of this stays in this browser.</p>
      <div><Button variant="primary" onClick={onClose}>Done</Button></div>
    </div>
  );
}

/** A goal's holdings, ticked, and what it has beside them. */
function Which({ place: p, money, whole: w, list, rows, onBack }: Props & { place: Place; onBack: () => void }) {
  const g = p.goal, say = useSay(money);
  const mine = [...realHoldings(list).filter(h => rows.some(r => r.id === h.id)).map(h => { const r = rows.find(x => x.id === h.id)!; return { key: holdingKey(h), label: r.label, value: r.value }; }),
    ...(list && list.cash > 0 && !list.cashFrom ? [{ key: CASH_KEY, label: 'Cash', value: list.cash as number | null }] : [])];
  const [keys, setKeys] = useState<string[]>(() => mine.filter(m => w.owners.get(m.key) === g.id).map(m => m.key));
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const has = setAside(g), chosen = mine.filter(m => keys.includes(m.key)), sum = chosen.reduce((a, m) => a + (m.value ?? 0), 0);
  // Near what the goal had: then it is all of it, and prices moved. Well under: the rest is somewhere else.
  const rest = typed !== undefined ? typed ?? 0 : g.away && g.away.rupees !== 'all' ? g.away.rupees : has > sum * 1.25 ? Math.round(has - sum) : 0;
  const save = () => {
    const from = listFrom(list), next = claim(money.current(), g.id, keys), priced = chosen.every(m => m.value !== null);
    say(updateGoal(next, g.id, keys.length ? { away: { rupees: rest, from }, ...(!g.track && priced && { saved: Math.round(sum + rest) }) } : { away: { rupees: 'all', from } }), `Saved. ${goalName(g)} counts once`);
    onBack();
  };
  return (
    <form className="nx-stack pl-sheet" onSubmit={e => { e.preventDefault(); save(); }}>
      <p className="nx-prose">You said {goalName(g)} has {rupees(has)}. Tick what that money is in. From then on the goal goes by today’s prices.</p>
      <fieldset className="mo-own">
        <legend className="nx-sr">Which of these is for {goalName(g)}?</legend>
        <ul className="nx-list">
          {mine.map(m => {
            const id = w.owners.get(m.key), owner = id !== undefined && id !== g.id ? money.goals.find(x => x.id === id) : undefined;
            return (
              <li key={m.key}><label>
                <input type="checkbox" checked={keys.includes(m.key)} disabled={!!owner} onChange={e => setKeys(e.target.checked ? [...keys, m.key] : keys.filter(k => k !== m.key))} />
                <span className="gl-name">{m.label}{owner ? <small>Belongs to {goalName(owner)}</small> : null}</span><span className="nx-num">{m.value === null ? 'No price' : rupees(m.value)}</span>
              </label></li>
            );
          })}
        </ul>
      </fieldset>
      {keys.length ? <RupeeInput label="And somewhere else" value={rest} max={MOST} onChange={setTyped} hint="Such as a bank account or a deposit that isn’t in your list. 0 if there is none." /> : null}
      <p aria-live="polite"><strong>{keys.length ? `${goalName(g)}: ${rupees(sum + rest)}` : `None ticked: all ${rupees(has)} is somewhere else`}</strong></p>
      <div className="nx-row"><Button type="submit" variant="primary">Save</Button><Button onClick={onBack}>Back</Button></div>
    </form>
  );
}
