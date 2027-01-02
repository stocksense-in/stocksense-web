'use client';
// The funds of one kind, or a search: rows on phones and tablets, a table with sortable headers on desktop.
import { Link } from '../../ui/Link';
import type { ReactNode, RefObject } from 'react';
import { fundsAddress } from '@/lib/addresses';
import {
  fmtAge, type FundCategories, type FundList as Funds, type FundSummary, isMixed, isTracker, MAX_SIDES, medianOf, openQuery, type OpenView, orderOf, PAGE_SIZE, pages, pct,
  type Sort, sortBy,
} from '@/lib/mf';
import { Badge, Chip } from '../../ui/Badge';
import { Button, IconButton } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Select } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { InfoTip } from '../../ui/Tooltip';
import { type Loaded, minus, missing, SORT_CHOICES, SORT_NAMES, useSlow } from './shared';

export const BEAT_MEANS = 'We look at every 3-year stretch in this fund’s history and count how often it did better than the middle fund of its kind. Funds are compared only with ones that hold the same sort of thing. Over 60% is a strong record. Also called rolling 3-year consistency.';
export const FALL_MEANS = 'The biggest drop from a high point to the next low. Ask yourself if you could have waited it out. It is measured on each week’s last value, so the lowest day was deeper: in March 2020, by 2 to 4 points for most share funds. Also called maximum drawdown.';

const figure = (f: FundSummary, s: Sort): ReactNode => {
  const got = f[s];
  if (typeof got !== 'number') return <span className="fp-none">{s === 'rolling_3y_beat_pct' && (f.age_years ?? 0) >= 3.5 ? 'Not compared' : missing(f, { return_1y: 1, return_5y: 5, volatility: 1, max_drawdown: 0.5 }[s as string] ?? 3.5)}</span>;
  return s === 'age_years' ? fmtAge(got) : minus(pct(got, s === 'max_drawdown' || s === 'rolling_3y_beat_pct' ? 0 : 1));
};

/** A fund that opened after the crash of 2020 hasn't been tested by one, so its small worst fall says when it starts. */
const since = (f: FundSummary, s: Sort) => (s === 'max_drawdown' && f.max_drawdown != null && f.history_from > '2020-02-29'
  ? <small className="fp-since">{f.launched && f.launched < '2020-01-01' ? 'held since' : 'since'} {new Date(`${f.history_from}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })}</small> : null);

/** A return that holds a gain that came once, with the return without it. */
const once = (f: FundSummary, s: Sort) => {
  const without = s === 'return_1y' || s === 'return_3y' || s === 'return_5y' ? f.one_off?.[s] : null;
  return without == null ? null : <small className="fp-since">{minus(pct(without))} without a one-time gain</small>;
};

const HEADS: Partial<Record<Sort, string>> = { rolling_3y_beat_pct: 'Beat similar', return_3y: '3 years, a year', return_5y: '5 years, a year', return_1y: 'Past year' };
const head = (s: Sort) => HEADS[s] ?? SORT_NAMES[s];

export function FundList({ view, result, loading, cats, pinned, countRef, go, retry, onOpen, clear, chosen, onChoose }: {
  view: OpenView; result: Loaded<Funds>; loading: boolean; cats: Loaded<FundCategories>; pinned: Loaded<FundSummary>; countRef: RefObject<HTMLParagraphElement | null>;
  go: (v: OpenView, how: 'push' | 'replace') => void; retry: () => void; onOpen: () => void; clear: () => void;
  chosen: number[]; onChoose: (f: FundSummary) => void;
}) {
  const slow = useSlow(loading);
  const trackers = !!view.category && isTracker(view);
  const order = orderOf(view);
  const total = result?.total ?? 0, last = pages(total);
  const funds = result?.funds.filter(f => f.code !== view.with) ?? [];
  const from = (view.page - 1) * PAGE_SIZE;
  const link = (f: FundSummary) => fundsAddress(openQuery({ ...view, code: f.code }), f.name);

  const category = cats?.categories.find(c => c.category === view.category);
  // Trackers of one index are compared with each other; they fit on one page, so the middle comes from it.
  const typical = view.q ? null : view.tracks ? (result && total === result.funds.length ? medianOf(result.funds) : null) : trackers ? null : category?.median;

  const tested = view.q || trackers ? null : category?.fall_through_2020;

  const base: Sort[] = trackers ? ['return_3y', 'return_5y', 'max_drawdown'] : ['rolling_3y_beat_pct', 'return_3y', 'max_drawdown'];
  const extra = view.sort !== 'name' && !base.includes(view.sort) ? [view.sort] : [];
  const phone = [...base, ...extra];
  const wide: Sort[] = [...(trackers ? [] : ['rolling_3y_beat_pct' as const]), 'return_3y', 'return_5y', 'max_drawdown', ...extra.filter(s => s !== 'return_5y' && s !== 'age_years'), 'age_years'];
  const choices = SORT_CHOICES.filter(s => s === view.sort || s !== 'rolling_3y_beat_pct' || !trackers);
  if (!choices.includes(view.sort)) choices.push(view.sort);

  const sub = (f: FundSummary) => [f.amc, view.category ? null : f.category, f.tracks && !view.tracks ? `follows ${f.tracks}` : null].filter(Boolean).join(', ');
  const name = (f: FundSummary, pin?: boolean) => (
    <>
      <Link href={link(f)} scroll={false} onClick={onOpen} data-code={f.code} aria-label={f.name}><span className="fp-name">{f.name}</span></Link>
      <small>{sub(f)}</small>
      {pin ? <Badge tone="brass">You were looking at this</Badge> : null}
    </>
  );
  const pick = (f: FundSummary) => {
    const on = chosen.includes(f.code);
    return <Chip icon={on ? 'check' : 'plus'} pressed={on} aria-label={`Compare ${f.name}`} disabled={!on && chosen.length >= MAX_SIDES} onClick={() => onChoose(f)}>Compare</Chip>;
  };
  const row = (f: FundSummary, pin?: boolean) => (
    <li key={f.code} data-pin={pin || undefined} className="fp-row">
      <div className="fp-rowhead"><div>{name(f, pin)}</div>{pin ? null : pick(f)}</div>
      <dl style={{ gridTemplateColumns: `repeat(${phone.length}, minmax(0, 1fr))` }}>{phone.map(s => <div key={s}><dt>{head(s)}</dt><dd className="nx-num">{figure(f, s)}{since(f, s)}{once(f, s)}</dd></div>)}</dl>
    </li>
  );
  const line = (f: FundSummary, pin?: boolean) => (
    <tr key={f.code} data-current={pin || undefined} data-link>
      <td>{name(f, pin)}</td>
      {wide.map(s => <td key={s} className="nx-td-num">{figure(f, s)}{since(f, s)}{once(f, s)}</td>)}
      <td className="fp-pick">{pin ? null : pick(f)}</td>
    </tr>
  );

  return (
    <Card>
      {typical?.return_3y != null ? (
        <p className="fp-typicalfund">
          The typical fund here: <strong>{minus(pct(typical.return_3y))} a year</strong> over 3 years{tested != null && tested < -0.5 ? <>. Those already open in the crash of 2020 fell <strong>{minus(pct(tested, 0))}</strong> at worst</>
            : typical.max_drawdown != null && typical.max_drawdown < -0.5 ? <>, worst fall <strong>{minus(pct(typical.max_drawdown, 0))}</strong></> : null}.
          <InfoTip term="Typical fund">The middle one: half the funds here did better and half did worse. Compare a fund with this, not with funds of another kind.</InfoTip>
        </p>
      ) : null}
      {view.category && !view.q && isMixed(view) ? (
        <p className="fp-typicalfund">{view.category === 'Sectoral/Thematic' ? 'These funds bet on different parts of the economy. “Beat similar” compares each one only with funds of the same part, such as pharma with pharma. A high return here mostly says which part did well.'
          : 'These funds hold very different things, so there is no typical one, and a high return mostly says what went up lately. The longest record comes first.'}</p>
      ) : null}
      <div className="fp-tools">
        <p ref={countRef} tabIndex={-1} role="status" className="fp-count">
          {result ? (total ? `${total.toLocaleString('en-IN')} ${total === 1 ? 'fund' : 'funds'}, by ${SORT_NAMES[view.sort].toLowerCase()}` : 'No funds') : ''}
        </p>
        <Select label="Sort" value={view.sort} options={choices.map(s => ({ id: s, label: SORT_NAMES[s] }))} onChange={s => { if (s !== view.sort) go(sortBy(view, s) as OpenView, 'replace'); }} />
      </div>

      {result === null ? <ErrorState title="We couldn’t load the funds" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState>
        : result === undefined ? <><SkeletonRows rows={8} what="funds" />{slow ? <p className="nx-note">Still loading…</p> : null}</>
        : !result.funds.length ? (
          total ? <EmptyState title="This page is past the end" actions={<Button size="sm" onClick={() => go({ ...view, page: 1 }, 'replace')}>Back to page 1</Button>} />
            : view.q ? <EmptyState icon="search" title={`No fund matches “${view.q}”`} actions={<Button size="sm" onClick={clear}>Clear search</Button>}>Try the fund company’s name alone, such as “hdfc”, or the ISIN from your statement. Funds get renamed: many that were called Bluechip or Top 100 are now called Large Cap.</EmptyState>
            : <EmptyState title="No funds of this kind" actions={<Button size="sm" onClick={clear}>See every kind</Button>}>It may have been renamed. Direct plans that are still open are listed by SEBI’s category names.</EmptyState>
        ) : (
          <div className="fp-results" aria-busy={loading}>
            <ul className="nx-list fp-rows">{pinned ? row(pinned, true) : null}{funds.map(f => row(f))}</ul>
            <table className="nx-table fp-table">
              <caption className="nx-sr">Funds sorted by {SORT_NAMES[view.sort].toLowerCase()}. Returns are a year.</caption>
              <thead>
                <tr>
                  {(['name', ...wide] as Sort[]).map(s => (
                    <th key={s} scope="col" className={s === 'name' ? undefined : 'nx-td-num'} aria-sort={view.sort === s ? (order === 'asc' ? 'ascending' : 'descending') : undefined}>
                      <button type="button" className="nx-sort" onClick={() => go(sortBy(view, s) as OpenView, 'replace')}>{s === 'name' ? 'Fund' : head(s)}<Icon name="arrow-down" size={14} /></button>
                      {s === 'rolling_3y_beat_pct' ? <InfoTip term="Beat similar funds">{BEAT_MEANS}</InfoTip> : s === 'max_drawdown' ? <InfoTip term="Worst fall">{FALL_MEANS}</InfoTip> : null}
                    </th>
                  ))}
                  <th scope="col"><span className="nx-sr">Compare</span></th>
                </tr>
              </thead>
              <tbody>{pinned ? line(pinned, true) : null}{funds.map(f => line(f))}</tbody>
            </table>
          </div>
        )}
      {slow && result ? <p className="nx-note" role="status">Still loading…</p> : null}

      {result?.funds.length ? (
        <div className="fp-foot">
          <p className="nx-note">Past returns say what happened, not what will.</p>
          {total > PAGE_SIZE ? (
            <nav aria-label="Pages of funds" className="nx-row">
              <IconButton icon="chevron-right" className="fp-prev" label="Previous page" disabled={view.page <= 1} onClick={() => go({ ...view, page: view.page - 1 }, 'push')} />
              <span className="nx-num">{from + 1}–{Math.min(total, from + PAGE_SIZE)} of {total.toLocaleString('en-IN')}</span>
              <IconButton icon="chevron-right" label="Next page" disabled={view.page >= last} onClick={() => go({ ...view, page: view.page + 1 }, 'push')} />
            </nav>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
