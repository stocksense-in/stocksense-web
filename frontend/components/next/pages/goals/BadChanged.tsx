'use client';
// Said once to people whose goals were saved while the lower figure was 2 points a year for everything: what it is now,
// and what that does to each of their goals.
import { badOff, FLAT, KINDS, monthlySip, PLANNER, plan, type GoalsState, type Off, type Risk } from '@/lib/goals';
import { inShort, leads } from '@/lib/goalTrack';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { rupees } from '../plan/basics';
import { about } from './FollowSheets';

const flat: Off = () => FLAT;

export function BadChanged({ state, risk, now, onClose }: { state: GoalsState; risk: Risk; now: string; onClose: () => void }) {
  const lines = state.goals.flatMap(g => {
    const name = g.name.trim() || (KINDS.find(k => k.id === g.kind)?.label ?? 'Goal');
    if (!g.track) {
      const [was, is] = [flat, badOff].map(off => monthlySip(plan(g, risk, off).sipIfBad));
      return was === is ? [] : [{ id: g.id, name, text: `the amount for a bad stretch goes from ${rupees(was)} to ${rupees(is)} a month.` }];
    }
    if (now >= g.track.by) return [];
    const old = { ...PLANNER, off: flat };
    const [was, is] = [old, PLANNER].map(p => about(leads(g.track!, g.kind, now, p).low)), [said, says] = [old, PLANNER].map(p => inShort(g, now, p));
    const parts = [was !== is ? `the lower end goes from ${was} to ${is}` : '', said !== says && said && says ? `it reads “${says}”, not “${said}”, because the range on the way is wider` : ''].filter(Boolean);
    return parts.length ? [{ id: g.id, name, text: `${parts.join(', and ')}.` }] : [];
  });
  if (!lines.length) return null;
  return (
    <div className="pl-heed gl-changed"><Icon name="info" size={18} />
      <div>
        <p><strong>The lower figure on your goals has changed.</strong> It used to take 2 points a year off every return. Now it comes from what really happened since 2007: shares did far worse than that over a few years, and closer to it over many. Plans leave shares before the date, so the change is often small. What you put in, your dates and the planned returns are the same.</p>
        <ul className="pl-bullets">{lines.map(l => <li key={l.id}><strong>{l.name}:</strong> {l.text}</li>)}</ul>
        <p className="nx-row"><Button size="sm" onClick={onClose}>Got it</Button></p>
      </div>
    </div>
  );
}
