'use client';
import { Link } from '../ui/Link';
import { useRef, useState } from 'react';
import type { ScreenPage } from '@/lib/api';
import { PATHS } from '@/lib/nav';
import { queries, RULES } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import {
  EMPTY, filterChips, filterCount, type Filters, firstOrder, fromQuery, IDEAS, pageRange, pressSort, profileFilters, type Screen, shownScreen, SORTS,
  type Sort, sortWords, toQuery,
} from '@/lib/screens';
import { useScreens } from '@/lib/screensStore';
import { onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { openSearch } from '../shell/Search';
import { FirstVisit, FirstWords, useQuery } from '../Opening';
import { PageHeader } from '../shell/Shell';
import { Chip } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Select } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { toast } from '../ui/Toast';
import { asQuery, PAGE_SIZE, useCompanies, useSectors, useSlow, useTypical, useWide } from './screener/data';
import { FilterForm } from './screener/Filters';
import { MyScreens, SaveScreen } from './screener/MyScreens';
import { CompanyRows, CompanyTable } from './screener/Results';
import { ScoreTip } from './screener/ScoreTip';
import './screener.css';

const companies = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'company' : 'companies'}`;
const pageIn = (p: URLSearchParams) => Math.max(1, Math.trunc(Number(p.get('page'))) || 1);

/** Puts a screen in the address, which is where the page reads it from. A screen with nothing chosen has a bare address. */
function visit(s: Screen, { page = 1, push }: { page?: number; push?: boolean } = {}) {
  const bare = filterCount(s.filters) === 0 && (s.sort === 'score' || (s.sort === 'market_cap' && !s.order));
  const q = [bare ? '' : toQuery(s), page > 1 ? `page=${page}` : ''].filter(Boolean).join('&');
  const to = window.location.pathname + (q ? `?${q}` : '');
  if (push) window.history.pushState(null, '', to); else window.history.replaceState(null, '', to);
}

export function ScreenerPage() {
  const params = useQuery();
  const { screen, chosen } = shownScreen(params);
  const page = pageIn(params);
  const query = chosen ? toQuery(screen) : '';
  const { profile } = useProfile();
  const { screens } = useScreens();
  const sectors = useSectors();
  const typical = useTypical(screen.filters.sector);
  const [sheet, setSheet] = useState<'filters' | 'screens' | 'save' | null>(null);
  const [tries, setTries] = useState(0); // a fresh filter sheet each time it opens
  const heading = useRef<HTMLHeadingElement>(null);
  // Once a closing sheet has let go of the page behind it.
  const toResults = () => setTimeout(() => heading.current?.focus({ preventScroll: true }));

  const sectorLabel = (code: string) => sectors?.find(s => s.code === code)?.label ?? code;
  const mine = profile ? profileFilters(profile, queries(profile), RULES[profile.risk]) : null;
  const myQuery = mine ? toQuery({ filters: mine.filters, sort: 'score' }) : null;

  // A new screen starts at its first page, from the top; Back returns to the one before.
  const open = (s: Screen) => {
    visit(s, { push: true });
    window.scrollTo({ top: 0 });
    toResults();
  };
  // Read the address again: a paused number may apply after another filter already changed it.
  const change = (patch: Partial<Filters>) => {
    const now = shownScreen(window.location.search).screen;
    visit({ ...now, filters: { ...now.filters, ...patch } });
  };

  return (
    <>
      <PageHeader title="Stocks" sub={chosen ? undefined : <FirstWords>Start from an idea, or set your own numbers. The list follows.</FirstWords>}
        action={<div className={chosen ? 'sc-find sc-find-later' : 'sc-find'}><Button icon="search" onClick={openSearch}>Search a company</Button></div>} />
      <FirstVisit meanwhile={<Card><SkeletonRows rows={8} what="companies" /></Card>}><div className="nx-stack sc">
        <section aria-labelledby="sc-ideas">
          <h2 id="sc-ideas" className={chosen ? 'nx-sr' : 'sc-ideas-title'}>Start from an idea</h2>
          <ul className={chosen ? 'sc-strip' : 'sc-ideas'} onFocus={e => e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }) /* half in view is enough for the browser, and hides the focus ring */}>
            {IDEAS.map(i => (
              <li key={i.id}>{chosen ? <Chip pressed={toQuery(i.screen) === query} onClick={() => open(i.screen)}>{i.label}</Chip>
                : <button type="button" className="sc-idea" onClick={() => open(i.screen)}><strong>{i.label}</strong><span>{i.hint}</span></button>}</li>
            ))}
            {mine ? (
              <li>{chosen ? <Chip pressed={myQuery === query} onClick={() => open({ filters: mine.filters, sort: 'score' })}>My profile’s checks</Chip>
                : <button type="button" className="sc-idea" onClick={() => open({ filters: mine.filters, sort: 'score' })}><strong>My profile’s checks</strong><span>{RULES[profile!.risk].label}: the same rules as “Fits my profile”, for you to change</span></button>}</li>
            ) : chosen ? null : (
              <li><Link href={PATHS.premium} className="sc-idea"><strong>Fits my profile</strong><span>Answer three questions and see which companies pass checks for you</span></Link></li>
            )}
            {screens.length ? (
              <li>{chosen ? <Chip icon="star" onClick={() => setSheet('screens')}>My screens ({screens.length})</Chip>
                : <button type="button" className="sc-idea" onClick={() => setSheet('screens')}><strong>My screens ({screens.length})</strong><span>The ones you saved: open, rename or delete</span></button>}</li>
            ) : null}
          </ul>
        </section>

        <div className="sc-split">
          <aside aria-labelledby="sc-filters" className="sc-side">
            <Card as="div">
              <div className="nx-sechead"><h2 id="sc-filters">Filters</h2>{filterCount(screen.filters) ? <Button size="sm" variant="quiet" onClick={() => visit({ filters: EMPTY, sort: 'score' })}>Clear all</Button> : null}</div>
              <FilterForm filters={screen.filters} onChange={change} sectors={sectors} typical={typical} wait={500} />
            </Card>
          </aside>
          <Results heading={heading} screen={screen} chosen={chosen} page={page} typical={typical} sectorLabel={sectorLabel}
            notes={mine && myQuery === query ? mine.notes : []} onSave={() => setSheet('save')} />
        </div>

        <div className="sc-bar"><Button variant="primary" icon="funnel" onClick={() => { setTries(t => t + 1); setSheet('filters'); }}>Filters{filterCount(screen.filters) ? ` (${filterCount(screen.filters)})` : ''}</Button></div>
      </div></FirstVisit>

      <FilterSheet key={tries} open={sheet === 'filters'} start={screen} sectors={sectors} onClose={() => setSheet(null)} onShow={s => { setSheet(null); visit(s); toResults(); }} />
      <MyScreens open={sheet === 'screens'} onClose={() => setSheet(null)} onOpen={q => open(fromQuery(q))} current={query} sectorLabel={sectorLabel} />
      <SaveScreen open={sheet === 'save'} onClose={() => setSheet(null)} onManage={() => setSheet('screens')} query={query}
        suggested={IDEAS.find(i => toQuery(i.screen) === query)?.label ?? filterChips(screen.filters, sectorLabel).slice(0, 2).map(c => c.label).join(', ')} />
    </>
  );
}

/** On a phone the filters are tried out in a sheet, whose button says what they would leave. */
function FilterSheet({ open, start, sectors, onClose, onShow }: { open: boolean; start: Screen; sectors: ReturnType<typeof useSectors>; onClose: () => void; onShow: (s: Screen) => void }) {
  const [filters, setFilters] = useState(start.filters);
  const typical = useTypical(filters.sector);
  const { data, loading } = useCompanies(open ? asQuery({ ...start, filters }, 1, 1) : null, 300);
  return (
    <Dialog kind="sheet" title="Filters" open={open} onClose={onClose}
      foot={<>
        {filterCount(filters) ? <Button variant="quiet" onClick={() => setFilters(EMPTY)}>Clear all</Button> : null}
        <Button variant="primary" className="sc-show" onClick={() => onShow({ ...start, filters })}><span aria-live="polite">{loading ? 'Counting…' : data ? (data.total ? `Show ${companies(data.total)}` : 'No company passes') : 'Show companies'}</span></Button>
      </>}>
      <FilterForm filters={filters} onChange={patch => setFilters(f => ({ ...f, ...patch }))} sectors={sectors} typical={typical} />
    </Dialog>
  );
}

function Results({ heading, screen, chosen, page, typical, sectorLabel, notes, onSave }: {
  heading: React.RefObject<HTMLHeadingElement | null>; screen: Screen; chosen: boolean; page: number; typical: ReturnType<typeof useTypical>;
  sectorLabel: (code: string) => string; notes: string[]; onSave: () => void;
}) {
  const late = useLate();
  const { data, loading, retry } = useCompanies(asQuery(screen, page));
  const slow = useSlow(loading);
  const wide = useWide();
  const [allChips, setAllChips] = useState(false);
  const buttons = useRef(new Map<string, HTMLElement>());

  const { filters: f } = screen;
  const chips = filterChips(f, sectorLabel);
  const room = wide ? 6 : 4; // about two rows
  const shownChips = allChips ? chips : chips.slice(0, room);
  const largest = !chips.length && screen.sort === 'market_cap' && !screen.order;
  const title = largest ? 'Largest companies' : loading ? 'Counting…' : data ? companies(data.total) : 'Companies';
  const numeric = f.min_score || f.max_pe || f.min_roe || f.max_de;

  const drop = (key: keyof Filters) => {
    const i = chips.findIndex(c => c.key === key);
    const next = chips[i + 1] ?? chips[i - 1];
    ((next && buttons.current.get(next.key)) ?? heading.current)?.focus({ preventScroll: true });
    visit({ ...screen, filters: { ...f, [key]: '' } });
  };
  const turn = (to: number) => {
    visit(screen, { page: to, push: true });
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  };
  const share = () => {
    const link = window.location.href;
    const manual = () => toast('Copy the address bar to share this screen');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(link).then(() => toast('Link copied. It opens this same screen'), manual);
  };
  // An unfiltered list isn't offered by score: it would read as a tip sheet.
  const sorts = SORTS.filter(s => s !== 'change_pct' && (chips.length || s !== 'score')).map(sort => ({ sort, order: firstOrder(sort) }));
  const at = { sort: screen.sort, order: screen.order ?? firstOrder(screen.sort) };
  const options = sorts.some(s => s.sort === at.sort && s.order === at.order) ? sorts : [at, ...sorts];

  return (
    <Card aria-labelledby="sc-results" className="sc-results">
      <div className="sc-head">
        <h2 id="sc-results" ref={heading} tabIndex={-1}>{title}</h2>
        <div className="sc-tools">
          <Select label="Sort by" hideLabel value={`${at.sort} ${at.order}`} options={options.map(o => ({ id: `${o.sort} ${o.order}`, label: sortWords(o.sort, o.order, onDay(late).trim() || 'by price') }))}
            onChange={v => { const [sort, order] = v.split(' ') as [Sort, 'asc' | 'desc']; visit({ filters: f, sort, ...(order === firstOrder(sort) ? {} : { order }) }); }} />
          {chosen ? <><Button size="sm" onClick={onSave}>Save</Button><Button size="sm" onClick={share}>Share</Button></> : null}
        </div>
      </div>
      <p className="nx-sr" role="status">{loading ? '' : data ? `${companies(data.total)}${largest ? ', largest first' : ''}` : ''}</p>

      {chips.length ? (
        <div className="sc-chips" role="group" aria-label="Filters in force">
          {shownChips.map(c => (
            <Chip key={c.key} ref={el => { if (el) buttons.current.set(c.key, el); else buttons.current.delete(c.key); }} aria-label={`Remove filter: ${c.label}`} onClick={() => drop(c.key)}>{c.label}<Icon name="close" size={14} /></Chip>
          ))}
          {chips.length > room ? <Button size="sm" variant="quiet" aria-expanded={allChips} onClick={() => setAllChips(a => !a)}>{allChips ? 'Fewer' : `+${chips.length - room} more`}</Button> : null}
          <Button size="sm" variant="quiet" onClick={() => { heading.current?.focus({ preventScroll: true }); visit({ filters: EMPTY, sort: 'score' }); }}>Clear all</Button>
        </div>
      ) : null}
      {notes.map(n => <p key={n} className="nx-note">{n}</p>)}
      {numeric ? <p className="nx-note">Companies that don’t report a figure you filter on are left out.{f.max_de ? ' So are most banks: their debt isn’t compared.' : ''}{f.max_pe || f.min_roe ? ' Where a one-off gain lifts a figure, the filter goes by what is left without it.' : ''}</p> : null}

      {screen.filters.watch && data && !data.watch_as_of ? <p className="nx-note">We couldn’t load NSE’s recent extra-watch lists, so shares on them are still in this list.</p> : null}
      <div aria-busy={loading} className={loading && data ? 'sc-dim' : undefined}>
        {data ? <List data={data} screen={screen} page={page} wide={wide} typical={typical} title={title} turn={turn} clear={() => visit({ filters: EMPTY, sort: 'score' })} />
          : loading ? <><SkeletonRows rows={8} what="companies" />{slow ? <p className="nx-note" role="status">Still loading…</p> : null}</>
          : <ErrorState title="We couldn’t load the companies" onRetry={retry}>Your filters are kept. Check your connection and try again.</ErrorState>}
      </div>
    </Card>
  );
}

function List({ data, screen, page, wide, typical, title, turn, clear }: {
  data: ScreenPage; screen: Screen; page: number; wide: boolean; typical: ReturnType<typeof useTypical>; title: string; turn: (page: number) => void; clear: () => void;
}) {
  const late = useLate();
  if (!data.total) return <EmptyState icon="funnel" title="No company passes all of these" actions={<Button size="sm" onClick={clear}>Clear all</Button>}>Try removing one of the filters above, starting with the strictest number.</EmptyState>;
  if (!data.results.length) return <EmptyState title="This page is past the end of the list" actions={<Button size="sm" onClick={() => turn(1)}>Go to the first page</Button>} />;
  const props = { rows: data.results, screen, caption: title, typical, onSort: (s: Sort) => visit({ filters: screen.filters, ...pressSort(screen, s) }) };
  const last = Math.ceil(data.total / PAGE_SIZE);
  return (
    <>
      {wide ? <CompanyTable {...props} /> : <CompanyRows {...props} />}
      <div className="sc-foot">
        <p className="nx-note">A list to read from, not to buy from. The score describes a company’s figures{late ? ' at the prices shown here' : ' today'}. We couldn’t show from past years that it tells you how a share will do.{wide ? null : <> What the score means<ScoreTip /></>}</p>
        {last > 1 ? (
          <nav aria-label="Pages of companies" className="nx-row">
            <span className="nx-note nx-num">{pageRange(data.page, PAGE_SIZE, data.total)}</span>
            <IconButton icon="chevron-right" className="sc-prev" label="Previous page" disabled={page <= 1} onClick={() => turn(page - 1)} />
            <IconButton icon="chevron-right" label="Next page" disabled={page >= last} onClick={() => turn(page + 1)} />
          </nav>
        ) : null}
      </div>
    </>
  );
}
