'use client';
// The first two levels of /funds: what the money is for, then which kind of fund. Nothing is ranked here.
import { Link } from '../../ui/Link';
import { useState } from 'react';
import { FUND_QUERIES } from '@/lib/funds';
import { categories } from '@/lib/goals';
import { categoryNote, EMPTY_VIEW, type FundCategories, type FundCategory, groupCategories, isTracker, type Kind, KINDS, openQuery, pct } from '@/lib/mf';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { LessonLink } from '../course/LessonLink';
import { KIND_NAMES, type Loaded } from './shared';

const FIRST = 4;
const href = (category: string, tracks?: string) => `/funds?${openQuery({ ...EMPTY_VIEW, category, tracks, sort: isTracker({ category, tracks }) ? 'return_3y' : 'rolling_3y_beat_pct' })}`;

/** The planner's one-line reason for each kind of fund, across the horizons it plans for. */
const WHY = new Map([0.5, 2, 4, 10].flatMap(years => {
  const c = categories(years, 'aggressive');
  return [...c.equity, ...c.debt, ...c.gold].map(x => [x.name, x.why] as const);
}));
const GOAL_KINDS = Object.entries(FUND_QUERIES).map(([name, q]) => ({ name, why: WHY.get(name), href: href(q.category, q.tracks) }));
const GOAL_CATEGORIES = new Set(Object.values(FUND_QUERIES).filter(q => !q.tracks).map(q => q.category));

export function Start({ cats, retry }: { cats: Loaded<FundCategories>; retry: () => void }) {
  const [all, setAll] = useState(false);
  const count = cats?.categories.length;
  return (
    <>
      <Card className="fp-new">
        <Disclosure summary="New to mutual funds? Start here">
          <p>A mutual fund pools money from many people and invests it in shares, bonds or gold. You own units of it, and the value of a unit goes up or down every working day. You can lose money, and nobody can promise a return.</p>
          <ol>
            <li><strong>When will you need the money?</strong> That decides the kind of fund. Money for the next three years doesn’t belong in shares.</li>
            <li><strong>Choose a kind below,</strong> then see how the funds in it differ. An index fund copies a list of companies. In the others a manager chooses.</li>
            <li><strong>Open one and look at its bad times first:</strong> its worst fall, and its worst start. Ask if you could have waited.</li>
          </ol>
          <LessonLink id="choosing-fund" ask="Want to go slower?" />
        </Disclosure>
        <p className="nx-note">Told to buy a certain fund, or have one already? Search for it above by the name on your app or statement, or by its ISIN.</p>
      </Card>

      <section aria-labelledby="fp-need">
        <h2 id="fp-need" className="fp-h2">What do you need it for?</h2>
        <ul className="fp-kinds">
          {KINDS.map(k => (
            <li key={k}>
              <Link href={`/funds?kind=${k}`} className="nx-card fp-kind">
                <span><strong>{KIND_NAMES[k].need}</strong><small>{KIND_NAMES[k].what}</small></span>
                <Icon name="chevron-right" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Card>
        <SectionHeader title="Kinds a goal usually needs" sub="The ones the goal planner builds a plan from." />
        <ul className="nx-list fp-links">
          {(all ? GOAL_KINDS : GOAL_KINDS.slice(0, FIRST)).map(k => (
            <li key={k.name}><Link href={k.href} className="nx-item"><span><span className="nx-item-name">{k.name}</span><small>{k.why}</small></span><Icon name="chevron-right" /></Link></li>
          ))}
        </ul>
        {all ? null : <Button size="sm" variant="quiet" onClick={() => setAll(true)}>Show all {GOAL_KINDS.length}</Button>}
      </Card>

      {cats === null ? <Card><ErrorState title="We couldn’t load the full list of kinds" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState></Card> : (
        <Card>
          <Disclosure summary={count ? `All ${count} kinds of fund` : 'Every kind of fund'}>
            {!cats ? <SkeletonRows rows={4} what="the kinds of fund" /> : (
              <div className="fp-all">
                {groupCategories(cats.categories).map(g => (
                  <section key={g.kind}>
                    <h3>{KIND_NAMES[g.kind].what}</h3>
                    <ul>{g.categories.map(c => <li key={c.category}><Link href={href(c.category)}>{c.category}</Link> <span>{c.funds}</span></li>)}</ul>
                  </section>
                ))}
              </div>
            )}
          </Disclosure>
        </Card>
      )}
    </>
  );
}

export function KindView({ kind, cats, retry }: { kind: Kind; cats: Loaded<FundCategories>; retry: () => void }) {
  if (cats === null) return <Card><ErrorState title="We couldn’t load the kinds of fund" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState></Card>;
  const group = cats ? groupCategories(cats.categories).find(g => g.kind === kind) : undefined;
  return (
    <Card>
      <SectionHeader title="Choose a kind" sub="Funds of one kind can be compared fairly. The figure is the typical fund’s return a year, over 3 years; a dash means its funds are too different to have one." />
      {!cats ? <SkeletonRows rows={8} what="the kinds of fund" />
        : !group ? <EmptyState title="No funds of this kind right now" />
        : <ul className="nx-list fp-links">{group.categories.map(c => <CategoryRow key={c.category} c={c} />)}</ul>}
    </Card>
  );
}

function CategoryRow({ c }: { c: FundCategory }) {
  // An index fund category mixes many indexes, so a middle figure says nothing about any one of them.
  const typical = isTracker(c) || c.median.return_3y == null ? null : c.median.return_3y;
  return (
    <li>
      <Link href={href(c.category)} className="nx-item">
        <span>
          <span className="nx-item-name">{c.category}</span>{GOAL_CATEGORIES.has(c.category) ? <Badge tone="brass">Goals often use it</Badge> : null}
          <small>{categoryNote(c.category)}</small>
        </span>
        <span className="nx-item-end">
          <span className="nx-num fp-typical">{typical === null ? '–' : pct(typical)}{typical === null ? <span className="nx-sr">no typical figure</span> : <span className="nx-sr"> a year, typical fund</span>}</span>
          <small>{c.funds} {c.funds === 1 ? 'fund' : 'funds'}</small>
        </span>
      </Link>
    </li>
  );
}
