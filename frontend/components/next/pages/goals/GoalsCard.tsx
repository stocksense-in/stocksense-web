'use client';
// Home's look at the goals being followed. Nothing until one has been started.
import Link from 'next/link';
import { KINDS, PLANNER } from '@/lib/goals';
import { inShort, lookDue, staleFor, today } from '@/lib/goalTrack';
import { useGoals } from '@/lib/goalsStore';
import { PATHS } from '@/lib/nav';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { rupees } from '../plan/basics';
import { useWhole } from '../money/useWhole';
import '../goals.css';

const SHOW = 3;

export function GoalsCard() {
  const { state } = useGoals();
  // By what they own today, as on the goal itself. Prices are asked for only when a goal goes by them.
  const { goals: live, month: m } = useWhole(!!state?.goals.some(g => g.track?.holds.length));
  const now = today();
  const all = live.filter(g => g.track).map(g => ({ g, stale: staleFor(g.track!, now), due: lookDue(g.track!, now) }));
  if (!all.length) return null;
  return (
    <Card>
      <SectionHeader title={all.length === 1 ? 'Your goal' : 'Your goals'} sub="Against the plan you started." />
      <ul className="nx-list gf-home">
        {all.slice(0, SHOW).map(({ g, stale, due }) => (
          <li key={g.id}>
            <Link href={`${PATHS.goals}?goal=${g.id}`}>
              <span className="gl-name">{g.name.trim() || KINDS.find(k => k.id === g.kind)?.label}{due ? <small>Time for the yearly look</small> : stale !== null ? <small>{g.track!.updates.length ? 'Last updated' : 'Started'} {stale} days ago. Time for a quick update?</small> : null}</span>
              <span>{inShort(g, now, PLANNER)}</span><Icon name="chevron-right" size={18} />
            </Link>
          </li>
        ))}
      </ul>
      {m.short > 0 ? <p className="nx-note">Your goals ask for {rupees(m.short)} more a month than you can put away. <Link className="nx-text-link" href={PATHS.goals}>See what would fit</Link></p> : null}
      {all.length > SHOW ? <ButtonLink href={PATHS.goals} variant="quiet" size="sm" iconEnd="arrow-right">See all {all.length}</ButtonLink> : null}
    </Card>
  );
}
