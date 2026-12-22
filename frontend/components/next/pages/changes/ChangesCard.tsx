'use client';
// Home's quick look at "What changed": the sources that answer for everything at once. It never marks anything as seen.
import { PATHS } from '@/lib/nav';
import { dayIST, spanWords } from '@/lib/whatChanged';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { SkeletonRows } from '../../ui/State';
import { useChanges } from './useChanges';
import '../changes.css';

const SHOW = 3;

export function ChangesCard() {
  const { mounted, empty, mine, base, got, view, down } = useChanges(false);
  // Someone with nothing yet has the next step above; when the server is away, the cards around this one say so.
  if (!mounted || empty || !mine.companies.length || down) return null;
  if (!got || !view) return <Card><SectionHeader title="What changed for you" /><SkeletonRows rows={2} what="what changed" /></Card>;
  const { items, span, happened } = view.changes;
  const words = spanWords(span, base, dayIST(got.now));
  const partial = !got.alerts || !got.calendar;
  const shown = [...items.filter(i => !i.ahead), ...items.filter(i => i.ahead)].slice(0, SHOW);
  return (
    <Card className="chg-card">
      <SectionHeader title="What changed for you" sub={happened ? `At a quick look, ${words}.` : partial ? 'Part of this didn’t load, so there may be more on the page.' : `Nothing new at a quick look ${words}, which is normal.${shown.length ? ' Coming up:' : ''}`} />
      {shown.length ? <ul className="nx-list">{shown.map(i => <li key={i.id}><span>{i.when}</span><p>{i.what}</p></li>)}</ul> : null}
      <ButtonLink href={PATHS.changes} variant="quiet" size="sm" iconEnd="arrow-right">{items.length > SHOW ? 'See all, and what each means' : 'See what it means'}</ButtonLink>
    </Card>
  );
}
