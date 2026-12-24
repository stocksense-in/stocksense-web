'use client';
// Home's look at the goals being followed. Nothing until one has been started.
import Link from 'next/link';
import { KINDS, PLANNER } from '@/lib/goals';
import { useGoals } from '@/lib/goalsStore';
import { inShort, lookDue, staleFor, today } from '@/lib/goalTrack';
import { PATHS } from '@/lib/nav';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import '../goals.css';

const SHOW = 3;

export function GoalsCard() {
  const { state } = useGoals();
  const now = today();
  const all = (state?.goals ?? []).filter(g => g.track).map(g => ({ g, stale: staleFor(g.track!, now), due: lookDue(g.track!, now) }));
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
      {all.length > SHOW ? <ButtonLink href={PATHS.goals} variant="quiet" size="sm" iconEnd="arrow-right">See all {all.length}</ButtonLink> : null}
    </Card>
  );
}
