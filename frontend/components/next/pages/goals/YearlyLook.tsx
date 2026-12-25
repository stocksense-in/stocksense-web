'use client';
// A few minutes once a year: where the goal is heading, whether its cost and the monthly amount still hold, and the mix.
import { useState } from 'react';
import { INFLATION, LOWER_BY, PLANNER, type Goal } from '@/lib/goals';
import { inTodaysMoney, leads, monthsBetween, replan, sooner, timeLeft, verdict } from '@/lib/goalTrack';
import { Chip } from '../../ui/Badge';
import { RupeeInput } from '../../ui/Field';
import { percent, rupees } from '../plan/parts';
import { about, monthOf, MOST, range, Sheet, type Followed } from './FollowSheets';

const upTo100 = (v: number) => Math.ceil(v / 100 - 1e-9) * 100;

/** `needs` is the monthly amount that closes the gap; `spare` what they can invest that no goal asks for. */
export function YearlyLook({ goal: g, now, needs, spare, mix, onClose, onSave }: { goal: Followed; now: string; needs: number | null; spare: number; mix: string; onClose: () => void; onSave: (g: Goal, changed: boolean) => void }) {
  const t = g.track, price = Math.round(inTodaysMoney(t.cost, t.by, now, PLANNER) / 100) * 100;
  const [target, setTarget] = useState<number | null>(price);
  const [sip, setSip] = useState<number | null>(t.sip);
  const changed = target !== price || (sip ?? 0) !== t.sip;
  const next = target && target > 0 ? (changed ? replan(g, { target, by: t.by, now, risk: t.risk, sip: sip ?? 0 }, PLANNER) : g) : null;
  const to = next ? leads(next.track, g.kind, now, PLANNER) : null;
  const early = next && changed ? sooner(next.track, g.kind, PLANNER) : 0;
  const amounts = [
    { label: 'As now', v: t.sip }, ...(t.sip > 0 ? [{ label: '10% more', v: upTo100(t.sip * 1.1) }] : []),
    ...(needs !== null && needs > t.sip ? [{ label: 'What it needs', v: needs }] : []), ...(spare >= 100 ? [{ label: 'With what’s free', v: t.sip + spare }] : []),
  ].filter((x, i, all) => all.findIndex(y => y.v === x.v) === i);
  const save = () => { if (next) onSave({ ...next, track: { ...next.track, looked: now } }, changed); };
  return (
    <Sheet title="Yearly look" action={changed ? 'Follow the changed plan' : 'Done for this year'} onClose={onClose} onSave={save}>
      <p className="nx-note">{timeLeft(monthsBetween(now, t.by))} left. Two questions; leaving both as they are is a fine answer.</p>
      <RupeeInput label="What does it cost today?" value={target} max={MOST} onChange={setTarget} error={target && target > 0 ? null : 'Enter what it costs today.'}
        hint={`${rupees(price)} is the plan’s figure, with prices rising ${percent(INFLATION)} a year. Change it if you know better.`} />
      <div>
        <RupeeInput label="What can you put in a month from here?" value={sip} max={MOST} onChange={setSip} hint="If your pay has gone up, part of the rise can go here before you get used to it." />
        <div className="nx-row nx-wrap gf-chips">{amounts.map(a => <Chip key={a.label} pressed={(sip ?? 0) === a.v} onClick={() => setSip(a.v)}>{a.label}: {rupees(a.v)}</Chip>)}</div>
      </div>
      {next && to ? (
        <div className="gf-plan" aria-live="polite">
          <p>Heading for <strong className="nx-num">{range(to.low, to.normal)}</strong> in {monthOf(t.by)}</p>
          <p>It will cost about {about(next.track.cost)}. {verdict(to, next.track.cost, percent(LOWER_BY), about)}</p>
          {early >= 2 ? <p>At planned returns it could be there about {timeLeft(early)} sooner.</p> : null}
          <p className="nx-note">An estimate, not a promise.{PLANNER.mix(monthsBetween(now, t.by) / 12, t.risk, g.kind).equity > 0 ? ' A bad stretch in shares can do worse than this.' : ''}</p>
        </div>
      ) : null}
      <div><h3 className="gf-sub">The mix</h3><p>{mix}</p></div>
    </Sheet>
  );
}
