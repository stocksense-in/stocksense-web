'use client';
// The three forms of a goal being followed: starting, a new line of figures, and changing the plan.
import { useState, type ReactNode } from 'react';
import { futureCost, monthlySip, plan, PLANNER, updateGoal, type Goal, type GoalsState, type Risk, type Track, type TrackUpdate } from '@/lib/goals';
import { addMonths, changedElsewhere, claim, held, holdingKey, inTodaysMoney, latest, monthsBetween, ownerOf, plannedPut, replan, start, today } from '@/lib/goalTrack';
import { PATHS } from '@/lib/nav';
import { Button, ButtonLink } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input, RupeeInput } from '../../ui/Field';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { rupees, YearsField } from '../plan/parts';
import type { Owned } from './useOwned';

export type Followed = Goal & { track: Track };
export const nice = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const monthOf = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
const MOST = 1e11;
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));

function Sheet({ title, action, onClose, onSave, children }: { title: string; action: string; onClose: () => void; onSave: () => void; children: ReactNode }) {
  return (
    <Dialog kind="sheet" open onClose={onClose} title={title} foot={<Button variant="primary" onClick={onSave}>{action}</Button>}>
      <form className="nx-stack gf-form" onSubmit={e => { e.preventDefault(); onSave(); }}>
        {children}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}

/** When they started, and, for a start in the past, where it stands today. */
export function StartSheet({ goal: g, risk, onClose, onSave }: { goal: Goal; risk: Risk; onClose: () => void; onSave: (t: Track) => void }) {
  const now = today();
  const [from, setFrom] = useState(now);
  const [lumpTyped, setLump] = useState<number | null | undefined>(undefined);
  const [valueTyped, setValue] = useState<number | null | undefined>(undefined);
  const [put, setPut] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const first = addMonths(now, -40 * 12);
  const dated = isDay(from) && from <= now && from >= first;
  const past = dated && from < now;
  const lump = lumpTyped === undefined ? (past ? 0 : g.saved) : lumpTyped ?? 0;
  const value = valueTyped === undefined ? g.saved || null : valueTyped;
  const made = dated ? start(g, { from, by: addMonths(now, g.years * 12), cost: futureCost(g.target, g.years), lump, risk }, PLANNER) : null;
  const flat = monthlySip(plan(g, risk).sip);
  const save = () => {
    setTried(true);
    if (!made || (past && (value === null || put === null))) return;
    onSave(past ? { ...made, updates: [{ on: now, value: value!, put: put! }] } : made);
  };
  return (
    <Sheet title="Follow this goal" action="Start following" onClose={onClose} onSave={save}>
      <p className="nx-note">We keep today’s plan and compare what you enter with it. Once a month is plenty.</p>
      <Input label="When did you start?" type="date" value={from} min={first} max={now} onChange={e => setFrom(e.target.value)} error={dated ? null : 'Pick today or an earlier day.'} />
      <RupeeInput label={past ? 'Already set aside on that day' : 'Already set aside'} value={lump} max={MOST} onChange={setLump} />
      {past ? (
        <>
          <RupeeInput label="Total put in so far" value={put} max={MOST} onChange={setPut} hint={`Everything you paid in${lump > 0 ? `, counting the ${rupees(lump)} you had then` : ''}. Not what it grew to.`} error={tried && put === null ? 'Enter what you’ve put in.' : null} />
          <RupeeInput label="Worth now" value={value} max={MOST} onChange={setValue} error={tried && value === null ? 'Enter what it is worth now.' : null} />
        </>
      ) : null}
      {made ? (
        <div className="gf-plan" aria-live="polite">
          <p>{made.sip > 0 ? <><strong className="nx-num">{rupees(made.sip)}</strong> a month until {monthOf(made.by)}</> : 'Nothing more needed if returns are as planned.'}</p>
          {past ? <p className="nx-note">What a plan from that day would have asked for.</p>
            : made.sip > flat ? <p className="nx-note">A little more than the {rupees(flat)} on the page. That figure uses today’s mix all the way; this one counts the move from shares to bonds near the date, and bonds usually earn less.</p> : null}
        </div>
      ) : null}
    </Sheet>
  );
}

/** One line: the day, what was put in so far and what it is worth, typed or taken from what they own. */
export function UpdateSheet({ goal: g, state, own, onClose, onSave }: { goal: Followed; state: GoalsState; own: Owned; onClose: () => void; onSave: (u: TrackUpdate, holds: string[]) => void }) {
  const now = today(), t = g.track, last = latest(t);
  const [on, setOn] = useState(now);
  const [put, setPut] = useState<number | null>(null);
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const [keys, setKeys] = useState(t.holds);
  const [tried, setTried] = useState(false);
  const mine = own.state?.holdings ?? [];
  const chosen = keys.filter(k => mine.some(h => holdingKey(h) === k));
  const got = own.rows && chosen.length ? held(own.state, own.rows, chosen) : null;
  const fromOwned = on === now && got && got.value > 0 ? Math.round(got.value) : null;
  const value = typed === undefined ? fromOwned : typed;
  const dated = isDay(on) && on >= t.from && on <= now;
  const planned = dated ? plannedPut(t, on) : null;
  const save = () => {
    setTried(true);
    if (dated && value !== null && put !== null) onSave({ on, value, put }, keys);
  };
  return (
    <Sheet title="Add an update" action="Save update" onClose={onClose} onSave={save}>
      <Input label="Day" type="date" value={on} min={t.from} max={now} onChange={e => setOn(e.target.value)} error={dated ? null : `Pick a day from ${nice(t.from)} to today.`} />
      <div>
        <RupeeInput label="Total put in so far" value={put} max={MOST} onChange={setPut} error={tried && put === null ? 'Enter what you’ve put in.' : null}
          hint={last && put !== null && put < last.put ? `Less than the ${rupees(last.put)} last time. That’s right if you took money out.` : `Everything you paid in${t.put > 0 ? `, counting the ${rupees(t.put)} at the start` : ''}. ${last ? `Last time: ${rupees(last.put)}.` : 'Not what it grew to.'}`} />
        {planned !== null && put !== planned ? <button type="button" className="nx-text-link gf-fill" onClick={() => setPut(planned)}>As planned: {rupees(planned)}</button> : null}
      </div>
      <RupeeInput label="Worth on that day" value={value} max={MOST} onChange={setTyped} error={tried && value === null ? 'Enter what it is worth.' : null}
        hint={typed === undefined && fromOwned !== null ? 'From the holdings chosen below, at the latest prices.' : undefined} />
      <fieldset className="gf-own">
        <legend>Which of your holdings are for this goal?</legend>
        {!mine.length ? (
          <><p className="nx-note">List your funds and shares once in Check-up, and we can work out the value for you.</p><ButtonLink size="sm" href={PATHS.checkup}>List what you own</ButtonLink></>
        ) : !own.rows ? <SkeletonRows rows={Math.min(3, mine.length)} what="what you own" /> : (
          <>
            {own.failed ? <ErrorState title="Some prices didn’t load" onRetry={own.retry}>You can type the value instead.</ErrorState> : null}
            <ul className="nx-list">
              {mine.map(h => {
                const key = holdingKey(h), row = own.rows!.find(r => r.id === h.id), owner = ownerOf(state.goals.filter(x => x.id !== g.id), key);
                return (
                  <li key={key}>
                    <label>
                      <input type="checkbox" checked={keys.includes(key)} disabled={!!owner} onChange={e => { setKeys(e.target.checked ? [...keys, key] : keys.filter(k => k !== key)); setTyped(undefined); }} />
                      <span className="gl-name">{row?.label ?? key}{owner ? <small>Belongs to {owner.name.trim() || 'another goal'}</small> : null}</span>
                      <span className="nx-num">{row?.value == null ? 'No price' : rupees(row.value)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {got?.missing.length ? <p className="nx-note">Not in the total, because there is no price today: {got.missing.join(', ')}.</p> : null}
            {got && fromOwned !== null && put !== null && got.invested < put * 0.8 ? <p className="nx-note">These cost you {rupees(got.invested)}, and you’ve put in {rupees(put)}. If the rest is somewhere else, such as a savings account, type the value of all of it.</p> : null}
            {got && on !== now ? <p className="nx-note">Prices here are today’s, so type the value for an earlier day.</p> : null}
          </>
        )}
        {own.practice ? <p className="nx-note">Your practice shares aren’t listed: virtual money can’t pay for a real goal.</p> : null}
      </fieldset>
    </Sheet>
  );
}

/** A new date or target from today, starting from the last figures. */
export function ChangeSheet({ goal: g, risk, onClose, onSave }: { goal: Followed; risk: Risk; onClose: () => void; onSave: (g: Goal) => void }) {
  const now = today(), t = g.track, elsewhere = changedElsewhere(g), over = now >= t.by;
  const [target, setTarget] = useState<number | null>(() => (elsewhere ? g.target : Math.round(inTodaysMoney(t.cost, t.by, now, PLANNER) / 100) * 100));
  const [years, setYears] = useState<number | undefined>(elsewhere ? g.years : over ? 1 : undefined);
  const by = years === undefined ? t.by : addMonths(now, years * 12);
  const last = latest(t);
  const next = target && target > 0 ? replan(g, { target, by, now, risk }, PLANNER) : null;
  const save = () => { if (next) onSave(next); };
  return (
    <Sheet title="Change the plan" action="Follow the changed plan" onClose={onClose} onSave={save}>
      <p className="nx-note">The new plan starts today from {rupees(last?.value ?? t.lump)}{last ? `, your figure of ${nice(last.on)}` : ''}. Updates so far are kept.</p>
      <RupeeInput label="Costs today" value={target} max={MOST} onChange={setTarget} error={target && target > 0 ? null : 'Enter what it costs today.'} />
      <YearsField label="Years away" value={years ?? Math.max(1, Math.round(monthsBetween(now, t.by) / 12))} max={50} onChange={setYears} hint={`Needed by ${monthOf(by)}`} />
      {next?.track ? <div className="gf-plan" aria-live="polite"><p>{next.track.sip > 0 ? <><strong className="nx-num">{rupees(next.track.sip)}</strong> a month until {monthOf(by)}</> : 'Nothing more needed if returns are as planned.'}</p>
        <p className="nx-note">The plan until now asked for {rupees(t.sip)} a month.</p></div> : null}
    </Sheet>
  );
}

/** Saves one line and what belongs to the goal; a line for the same day is replaced. */
export function withUpdate(s: GoalsState, g: Followed, u: TrackUpdate, holds: string[]): GoalsState {
  const track = s.goals.find(x => x.id === g.id)?.track ?? g.track;
  const updates = [...track.updates.filter(x => x.on !== u.on), u].sort((a, b) => a.on.localeCompare(b.on));
  return claim(updateGoal(s, g.id, { track: { ...track, updates } }), g.id, holds);
}
