'use client';
import { Link } from '../ui/Link';
import { useEffect, useState } from 'react';
import type { Alert, Economy, EconomySeries, Geopolitics, IndexQuote, NewsEvent, Overview, StockOut } from '@/lib/api';
import { ALERT_LABEL, api, fmtCrore, fmtNum, timeAgo } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { INDICES, loadIndices, pricesTaken } from '@/lib/indices';
import { doneCount, next } from '@/lib/journey';
import { dated, onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { pageHref, PATHS } from '@/lib/nav';
import { setOwnerPath } from '@/lib/ownerStore';
import { daySentence, endsOf, largestDeals, newestAlerts, scoreVerdict } from '@/lib/today';
import { useWatchlist } from '@/lib/watchlist';
import { whileSeen } from '@/lib/whileSeen';
import { stepHref, usePath } from '../path/usePath';
import { openSearch } from '../shell/Search';
import { PageHeader } from '../shell/Shell';
import { Badge, LevelBadge } from '../ui/Badge';
import { MoveBars } from '../ui/BarList';
import { Button, ButtonLink, IconButton } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Fold } from '../ui/Fold';
import { Icon } from '../ui/Icon';
import { Change, Price } from '../ui/Price';
import { List, StockRow } from '../ui/Rows';
import { Sparkline } from '../ui/Sparkline';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../ui/State';
import { Table } from '../ui/Table';
import { Segmented } from '../ui/Tabs';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { ComingUp } from './calendar/Upcoming';
import { RecallCard } from './course/RecallCard';
import { CopyCard } from './home/CopyCard';
import { ChangesCard, GoalsCard } from './home/Yours';
import { WatchTag } from './stock/ExtraWatch';
import { InsolvencyTag } from './stock/Insolvency';
import './home.css';

/** undefined while loading, null when it couldn't be loaded. */
type Loaded<T> = T | null | undefined;

const day = (d: string, year = false) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });

/** Loads once, then again every `every` ms. A failed refresh keeps what is already on screen. */
function usePolled<T>(load: () => Promise<T | null>, every?: number): [Loaded<T>, () => void] {
  const [data, setData] = useState<Loaded<T>>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const tick = () => load().then(r => { if (alive) setData(old => r ?? old ?? null); });
    tick();
    const stop = every ? whileSeen(tick, every) : undefined;
    return () => { alive = false; stop?.(); };
  }, [load, every, attempt]);
  return [data, () => { setData(undefined); setAttempt(a => a + 1); }];
}

const loadNews = () => api.news({ limit: 6 });
const loadGeo = () => api.geopolitics(0);
const loadDeals = () => api.alerts({ kind: 'big_deal', days: 3, limit: 200 });

export function HomePage() {
  const [quotes] = usePolled(loadIndices, 15_000);
  const [overview, retry] = usePolled(api.overview, 60_000);
  const taken = pricesTaken(overview?.indices);
  const path = usePath();
  const { list } = useWatchlist();
  const late = useLate();
  return (
    <>
      <PageHeader title="What to do next" />
      <div className="nx-stack hp">
        {/* What someone really owns comes before a lesson. */}
        {path.owns ? <ChangesCard /> : null}
        <NextStep path={path} />
        <RecallCard />
        <div className="hp-mine">
          <div className="nx-stack hp"><GoalsCard />{path.owns ? null : <ChangesCard />}</div>
          {/* An empty list says nothing to someone on lesson 2, so it waits for the step that is about it. */}
          {list.length || path.now?.id === 'shortlist' ? <Watchlist /> : null}
        </div>
        <CopyCard />
        <section className="nx-stack hp" aria-labelledby="hp-market">
          <div className="hp-market"><h2 id="hp-market">{dated(late, 'Today’s market', d => `The market on ${d}`, 'The market')}</h2><p>{daySentence(quotes ?? null, overview?.breadth) ?? 'How shares moved. Nothing here needs you to act.'}</p></div>
          <Indices quotes={quotes} taken={taken} />
          <Fold label="More: biggest moves, sectors, news and the economy" lazy>
            <div className="hp-split">
              <div className="nx-stack hp">
                <Movers overview={overview} retry={retry} />
                <Sectors overview={overview} retry={retry} />
                <News />
              </div>
              <div className="nx-stack hp">
                <Breadth overview={overview} />
                <ComingUp />
                <EconomyCard />
                <Deals />
              </div>
            </div>
          </Fold>
        </section>
      </div>
    </>
  );
}

function NextStep({ path: { all, end, owner, shares } }: { path: ReturnType<typeof usePath> }) {
  const now = next(all);
  const [said, setSaid] = useState('');
  // One button both ways, so that it keeps the focus and the way back is where the choice was.
  const other = () => { setOwnerPath(!owner, shares); setSaid(owner ? 'The beginner’s path is back.' : 'Five steps for the shares you own.'); };
  return (
    <Card tone="brass" aria-labelledby="next-step">
      <div className="hp-next">
        <div>
          <p className="hp-next-count">{now ? `${doneCount(all)} of ${all.length} done` : `All ${all.length} steps done`}</p>
          <h2 id="next-step">{(now ?? end).title}</h2>
          <p>{(now ?? end).why}</p>
          <div className="hp-next-do">
            {now ? <ButtonLink href={stepHref(now)} variant="primary" iconEnd="arrow-right">{now.action}</ButtonLink> : <ButtonLink href={end.href ?? pageHref(end.page, end.query)} iconEnd="arrow-right">{end.action}</ButtonLink>}
            <Button variant="quiet" onClick={other}>{owner ? 'Show the beginner’s path' : 'I already own shares'}</Button>
          </div>
          <span className="nx-sr" role="status">{said}</span>
        </div>
        <Fold label={`See all ${all.length} steps`} less="Hide the steps">
          <ol className="hp-steps">
          {all.map((s, i) => (
            <li key={s.id} data-state={s.done ? 'done' : s === now ? 'now' : undefined}>
              <Link href={stepHref(s)}>
                <span className="hp-step-mark" aria-hidden="true">{s.done ? <Icon name="check" size={16} /> : i + 1}</span>
                <span className="hp-step-name">{s.title}{s.done ? <span className="nx-sr"> (done)</span> : null}</span>
                <span className="hp-step-at">{s.progress}</span>
              </Link>
            </li>
          ))}
        </ol>
        </Fold>
      </div>
    </Card>
  );
}

function Indices({ quotes, taken }: { quotes: Loaded<IndexQuote[]>; taken: string | null }) {
  const late = useLate();
  if (quotes === null) return <Card><ErrorState title="Index prices didn’t load">{late ? null : 'They refresh every 15 seconds, so they may be back shortly.'}</ErrorState></Card>;
  return (
    <Card pad={false} aria-label={`Indices${taken ? `, ${taken}` : ''}`}>
      <dl className="hp-indices">
        {INDICES.map(i => {
          const q = quotes?.find(x => x.symbol === i.symbol);
          return (
            <div key={i.symbol}>
              <dt>{i.label}<InfoTip term={i.label}>{i.means}</InfoTip></dt>
              {quotes === undefined ? <dd><Skeleton w={110} h={26} /><Skeleton w={60} h={14} /></dd> : (
                <dd><strong className="nx-num">{fmtNum(q?.price, 2)}</strong><Change pct={q?.change_pct} plain={i.symbol === 'INDIAVIX'} /></dd>
              )}
            </div>
          );
        })}
      </dl>
    </Card>
  );
}

function Watchlist() {
  const { list, toggle } = useWatchlist();
  const key = list.join(',');
  const [data, setData] = useState<{ key: string; stocks: StockOut[] | null; alerts: Alert[] } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    Promise.all([api.screen({ symbols: key, sort: 'name', page_size: 100 }), api.alerts({ symbols: key, days: 10, limit: 300 })])
      .then(([s, a]) => { if (alive) setData({ key, stocks: s?.results ?? null, alerts: a?.alerts ?? [] }); });
    return () => { alive = false; };
  }, [key, attempt]);

  // While a changed list reloads, keep the rows already known.
  const known = new Map((data?.stocks ?? []).map(s => [s.symbol, s]));
  const alerts = newestAlerts(data?.alerts ?? []);
  const loading = !!key && data?.key !== key;
  const remove = (symbol: string) => { toggle(symbol); toast(`${symbol} removed from your watchlist`, { label: 'Undo', run: () => toggle(symbol) }); };

  return (
    <Card>
      <SectionHeader title="Your watchlist" sub={list.length ? 'Prices and anything notable in the last two weeks. Saved in this browser.' : undefined}
        action={list.length ? <Button size="sm" icon="plus" onClick={openSearch}>Add</Button> : undefined} />
      {!list.length ? (
        <EmptyState icon="star" title="Nothing here yet" actions={<Button size="sm" icon="search" onClick={openSearch}>Find a company</Button>}>
          Open a company and press Watch. Its price, results, large orders and promoter stake changes then show up here.
        </EmptyState>
      ) : loading && !known.size ? <SkeletonRows rows={Math.min(5, list.length)} what="your watchlist" />
        : data?.stocks === null ? <ErrorState title="Your watchlist’s prices didn’t load" onRetry={() => { setData(null); setAttempt(a => a + 1); }}>The list itself is safe in this browser.</ErrorState>
        : (
          <List>
            {list.map(symbol => {
              const s = known.get(symbol) ?? { symbol, name: null, price: null, change_pct: null, sector_label: null, score: null };
              const a = alerts.get(symbol);
              return (
                <StockRow key={symbol} stock={s} sub={<>{symbol}{s.score === null ? null : `, score ${s.score} of 100`}{'insolvency' in s ? <> <InsolvencyTag stock={s} /><WatchTag stock={s} /></> : null}</>}
                  end={<IconButton icon="close" label={`Stop watching ${s.name ?? symbol}`} onClick={() => remove(symbol)} />}
                  note={a ? <><Badge>{ALERT_LABEL[a.alert.kind] ?? a.alert.kind}</Badge>{a.alert.text}{a.more ? ` And ${a.more} more.` : ''}</> : undefined} />
              );
            })}
          </List>
        )}
    </Card>
  );
}

function Movers({ overview, retry }: { overview: Loaded<Overview>; retry: () => void }) {
  const [side, setSide] = useState<'gainers' | 'losers'>('gainers');
  const late = useLate();
  return (
    <Card>
      <SectionHeader title={`Biggest moves${onDay(late)}`} sub="A big one-day move says what the market did, not whether the company is good. The score does that."
        action={<Segmented label="Which moves" value={side} onChange={setSide} options={[{ id: 'gainers', label: 'Up' }, { id: 'losers', label: 'Down' }]} />} />
      {overview === undefined ? <SkeletonRows rows={6} what="the biggest moves" />
        : overview === null ? <ErrorState title="Market data didn’t load" onRetry={retry}>The StockSense server isn’t answering. Your saved goals, profile and lessons still work.</ErrorState>
        : !overview.movers[side].length ? <EmptyState icon="clock" title={late ? 'No prices to show' : 'No moves yet'}>{late ? null : 'Prices appear here once trading starts at 9:15 am.'}</EmptyState>
        : (
          <Table key={side} flush caption={`Stocks that ${side === 'gainers' ? 'rose' : 'fell'} most${onDay(late)}`} rows={overview.movers[side].slice(0, 6)} rowKey={s => s.symbol}
            columns={[
              { key: 'name', label: 'Company', cell: s => <Link href={companyHref(s.symbol)}><strong>{s.name ?? s.symbol}</strong><small>{[s.symbol, s.sector_label].filter(Boolean).join(', ')}</small><InsolvencyTag stock={s} /><WatchTag stock={s} /></Link> },
              { key: 'price', label: 'Price', num: true, cell: s => <Price value={s.price} /> },
              { key: 'change', label: 'Change', num: true, sort: s => s.change_pct, cell: s => <Change pct={s.change_pct} /> },
              { key: 'score', label: 'Score', num: true, sort: s => s.score, tip: <InfoTip term="StockSense score">Fundamentals out of 100, against companies in the same sector. 65 and up is Strong, under 45 is Weak.</InfoTip>,
                cell: s => s.score === null ? 'Not scored' : <span className="hp-score">{s.score}<LevelBadge verdict={scoreVerdict(s.score)} /></span> },
            ]} />
        )}
    </Card>
  );
}

function Sectors({ overview, retry }: { overview: Loaded<Overview>; retry: () => void }) {
  const late = useLate();
  if (overview === null) return null; // Movers, just above, says so and offers the retry
  const shown = endsOf(overview?.sectors ?? [], 4);
  return (
    <Card>
      <SectionHeader title="Sectors" sub={`${(overview?.sectors.length ?? 0) > 8 ? 'The four best and four worst. ' : ''}Each is the average of its companies, with larger ones counting for more.`} />
      {overview === undefined ? <SkeletonRows rows={8} what="sectors" />
        : shown.length ? <MoveBars items={shown.map(s => ({ label: s.label, pct: s.change_pct, shown: <Change pct={s.change_pct} />, title: `${s.advancers} up, ${s.decliners} down` }))} />
        : <EmptyState icon="clock" title={late ? 'No prices to show' : 'No sector moves yet'} actions={<Button size="sm" onClick={retry}>Check again</Button>} />}
    </Card>
  );
}

function Breadth({ overview }: { overview: Loaded<Overview> }) {
  if (overview === null) return null;
  const b = overview?.breadth;
  const total = b ? b.advancers + b.decliners + b.unchanged : 0;
  if (b && !total) return null;
  const count = (n: number) => n.toLocaleString('en-IN');
  return (
    <Card>
      <SectionHeader title="How widespread it was" tip={<InfoTip term="Market breadth">How many stocks rose against how many fell. An index can rise on a few huge companies while most stocks fall.</InfoTip>} />
      {!b ? <Loading what="market breadth"><Skeleton h={12} /><Skeleton w="70%" /></Loading> : (
        <>
          <div className="hp-breadth" aria-hidden="true"><i data-dir="up" style={{ flexGrow: b.advancers }} /><i style={{ flexGrow: b.unchanged }} /><i data-dir="down" style={{ flexGrow: b.decliners }} /></div>
          <dl className="hp-breadth-key">
            <div><dt><Icon name="arrow-up" size={14} />Rose</dt><dd className="nx-num">{count(b.advancers)}</dd></div>
            <div><dt>Unchanged</dt><dd className="nx-num">{count(b.unchanged)}</dd></div>
            <div><dt><Icon name="arrow-down" size={14} />Fell</dt><dd className="nx-num">{count(b.decliners)}</dd></div>
          </dl>
          <p className="nx-note">{Math.round((b.advancers / total) * 100)} in every 100 NSE stocks rose.</p>
        </>
      )}
    </Card>
  );
}

const figure = (s: EconomySeries) => (s.unit === 'US$ bn' ? `$${fmtNum(s.value, 0)} bn` : `${fmtNum(s.value, 2)}%`);

function EconomyCard() {
  const [doc] = usePolled<Economy>(api.economy);
  if (doc === null || (doc && !doc.series.length)) return null;
  return (
    <Card>
      <SectionHeader title="India’s economy" sub="Open one to see what it means for shares." />
      {!doc ? <SkeletonRows rows={4} what="the economy" /> : (
        <ul className="nx-list">
          {doc.series.map(s => (
            <li key={s.series}>
              <Disclosure plain summary={
                <span className="hp-econ">
                  <span>{s.label}<small>{s.series === 'repo_rate' ? day(s.period, true) : new Date(s.period + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</small></span>
                  <Sparkline values={s.history.map(([, v]) => v)} step={s.series === 'repo_rate'} width={64} />
                  <strong className="nx-num">{figure(s)}</strong>
                </span>
              }>
                <p><strong>{s.note}</strong></p>
                <p>{s.why}</p>
                <p className="nx-note">{s.source}, published {day(s.released, true)}.</p>
              </Disclosure>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Deals() {
  const [data] = usePolled(loadDeals);
  const top = largestDeals(data?.alerts ?? [], 5);
  if (!top) return null; // loading, unavailable, or no deal of ₹10 crore or more lately
  return (
    <Card>
      <SectionHeader title="Large investors’ trades" sub={`The biggest on ${day(top.date)}, each ₹10 crore or more.`} />
      <List>
        {top.deals.map((d, i) => {
          const row = (
            <>
              <div style={{ minWidth: 0 }}><div className="nx-item-name">{d.symbol}</div><div className="nx-item-sub">{d.investor}, {d.block ? 'block deal' : 'bulk deal'}</div></div>
              <div className="nx-item-end"><div className="nx-num">{fmtCrore(d.crore)}</div><div><Badge tone={d.bought ? 'gain' : 'loss'} icon={d.bought ? 'arrow-up' : 'arrow-down'}>{d.bought ? 'Bought' : 'Sold'}</Badge></div></div>
            </>
          );
          return <li key={d.symbol + i}>{d.known ? <Link href={companyHref(d.symbol, 'events')} className="nx-item" title={d.text}>{row}</Link> : <div className="nx-item" title={d.text}>{row}</div>}</li>;
        })}
      </List>
      <p className="nx-note">A fund building or cutting a stake is worth a look, not a reason on its own.</p>
    </Card>
  );
}

function News() {
  const [news, retry] = usePolled<NewsEvent[]>(loadNews);
  const [geo] = usePolled<Geopolitics>(loadGeo);
  const top = geo?.exposure.slice(0, 3).map(e => e.sector) ?? [];
  return (
    <Card>
      <SectionHeader title="In the news" sub={top.length ? `Most talked about: ${top.join(', ')}.` : undefined} />
      {news === undefined ? <SkeletonRows rows={5} what="headlines" />
        : news === null ? <ErrorState title="Headlines didn’t load" onRetry={retry} />
        : !news.length ? <EmptyState title="No market headlines right now" />
        : (
          <ul className="nx-list hp-news">
            {news.map(n => (
              <li key={n.link}>
                <a href={n.link} target="_blank" rel="noopener noreferrer">{n.title}<span className="nx-sr"> (opens in a new tab)</span></a>
                <p>{[n.source, timeAgo(n.published)].filter(Boolean).join(', ')}{n.sectors[0] ? `. ${n.sectors[0].sector}: ${n.sectors[0].label.toLowerCase()}` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      <ButtonLink href={PATHS.geo} variant="quiet" size="sm" iconEnd="arrow-right">What past events did to sectors</ButtonLink>
    </Card>
  );
}
