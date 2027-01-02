'use client';
import { Link } from '../ui/Link';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import type { Alert, Business, CompanyEvents, CompanyHeadline, Concall, Dividends, Financials, History, Holders, StockDetail } from '@/lib/api';
import { ALERT_LABEL, api, fmtCrore, fmtNum, fmtPct, fmtRupees } from '@/lib/api';
import { dividendMarks, dividendNote, sinceDay, startNote } from '@/lib/chartNotes';
import { sellHref } from '@/lib/sellHref';
import { compareHref, practiceHref, sharesFor, themeHref, tipHref } from '@/lib/links';
import { BUSINESS, COMPANY_TABS, companyFromAddress, companyHref, type CompanyTab } from '@/lib/company';
import { pageHref } from '@/lib/nav';
import { useWatchlist } from '@/lib/watchlist';
import { useKnown } from '../known';
import { openSearch } from '../shell/Search';
import { PageHeader } from '../shell/Shell';
import { Badge, LevelBadge, type BadgeTone } from '../ui/Badge';
import { Button, ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Fold } from '../ui/Fold';
import { LineChart } from '../ui/LineChart';
import { Meter } from '../ui/Meter';
import { OneOffMark } from '../ui/OneOff';
import { Change, Price } from '../ui/Price';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../ui/State';
import { Facts } from '../ui/Stat';
import { Segmented, TabPanel, Tabs } from '../ui/Tabs';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { useLater } from '../ui/later';
import { useWide } from '../ui/useWide';
import { CompanyDates } from './calendar/Upcoming';
import { BecameCard } from './stock/Became';
import { BusinessCard, BusinessLead } from './stock/BusinessPanel';
import { WatchBanner } from './stock/ExtraWatch';
import { InsolvencyBanner } from './stock/Insolvency';
import { CallPanel, ChecklistPanel, DividendsPanel, FilingsPanel, FinancialsPanel, HoldersPanel, loadPanels, NewsPanel, PeersPanel } from './stock/Panels';
import { ScorePanel } from './stock/ScorePanel';
import { noPe } from '@/lib/pe';
import { partedInChart } from '@/lib/parted';
import { dated, onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import './stock.css';

const PerStock = dynamic(() => import('./stock/PerStock').then(m => m.PerStock, () => function NoAmount() { return null; }));

/** undefined while loading, null when it couldn't be loaded. */
type Loaded<T> = T | null | undefined;

export interface CompanyData { fin: Loaded<Financials>; holders: Loaded<Holders>; divs: Loaded<Dividends>; events: Loaded<CompanyEvents>; call: Loaded<Concall>; news: Loaded<CompanyHeadline[]> }
const NOTHING: CompanyData = { fin: undefined, holders: undefined, divs: undefined, events: undefined, call: undefined, news: undefined };

export function StockPage() {
  const { symbol, example } = companyFromAddress(usePathname(), null);
  // The server doesn't know the tab, so this is what its HTML holds: the name, and room for what is on its way.
  return example ? <Opened /> : <Suspense fallback={<LoadingPage symbol={symbol} />}><Opened /></Suspense>;
}

function Opened() {
  const { symbol, tab, example } = companyFromAddress(usePathname(), useSearchParams());
  const setTab = useCallback((t: CompanyTab) => window.history.replaceState(null, '', companyHref(symbol, t)), [symbol]);
  const [each, setEach] = useState<number | null>(null);
  // Everything below belongs to one company: a new symbol starts afresh.
  return <><PerStock onEach={setEach} /><Company key={symbol} symbol={symbol} tab={tab} setTab={setTab} example={example} each={each} /></>;
}

const crumbs = (name: string) => [{ label: 'Stocks', href: pageHref('screener') }, { label: name }];

function Company({ symbol, tab, setTab, example, each }: { symbol: string; tab: CompanyTab; setTab: (t: CompanyTab) => void; example: boolean; /** What a plan puts in one company, once that is known. */ each: number | null }) {
  const known = useKnown();
  const late = useLate();
  const [detail, setDetail] = useState<StockDetail | 'loading' | 'notfound' | 'offline'>('loading');
  const [data, setData] = useState(NOTHING);
  const [first, setFirst] = useState<Promise<History | null> | null>(null);
  const [business, setBusiness] = useState<Loaded<Business>>(undefined);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    const { signal } = ctl;
    const put = <K extends keyof CompanyData>(k: K, load: Promise<CompanyData[K]>) => load.then(v => { if (!signal.aborted) setData(d => ({ ...d, [k]: v })); });
    const year = api.history(symbol, '1y', signal); // the chart opens on it, so it shouldn't wait for the company
    (async () => {
      const d = await api.stock(symbol, signal);
      if (signal.aborted) return;
      if (!d) {
        // The API gives null both for an unknown symbol and when it is down; a search tells them apart.
        const probe = await api.search(symbol, signal);
        if (!signal.aborted) setDetail(probe === null ? 'offline' : 'notfound');
        return;
      }
      setFirst(year);
      setDetail(d);
      if (d.available.financials) put('fin', api.financials(symbol, signal));
      if (d.available.holders) put('holders', api.holders(symbol, signal));
      if (d.available.dividends) put('divs', api.dividends(symbol, signal));
      if (d.available.business) api.business(symbol, signal).then(b => { if (!signal.aborted) setBusiness(b); });
      if (d.available.events) put('events', api.events(symbol, signal));
      if (d.available.concall) put('call', api.concall(symbol, signal));
      api.alerts({ symbols: symbol, days: 10 }, signal).then(a => { if (!signal.aborted) setAlerts(a?.alerts ?? []); });
    })();
    return () => ctl.abort();
  }, [symbol, attempt]);

  useLater(loadPanels);

  // Headlines are fetched the first time their tab is opened.
  const ready = typeof detail === 'object';
  const wantsNews = ready && tab === 'news' && data.news === undefined;
  useEffect(() => {
    if (!wantsNews) return;
    let alive = true;
    api.companyNews(symbol, 20).then(news => { if (alive) setData(d => ({ ...d, news })); });
    return () => { alive = false; };
  }, [wantsNews, symbol]);

  const retry = () => { setDetail('loading'); setData(NOTHING); setBusiness(undefined); setAttempt(a => a + 1); };

  if (detail === 'loading') return <LoadingPage symbol={symbol} />;
  if (detail === 'offline') {
    return <><PageHeader title={known?.name ?? symbol} crumbs={crumbs(known?.name ?? symbol)} /><Card><ErrorState title="Company data didn’t load" onRetry={retry}>The StockSense server isn’t answering. Your watchlist, goals and lessons still work.</ErrorState></Card></>;
  }
  if (detail === 'notfound') {
    return (
      <>
        <PageHeader title="No such company" />
        <Card>
          <EmptyState h="h2" icon="search" title={`Nothing on NSE is listed as “${symbol}”`} actions={<Button size="sm" icon="search" onClick={openSearch}>Find a company</Button>}>
            Search by the company’s name instead. It may also have changed its symbol, or be listed only on BSE.
          </EmptyState>
        </Card>
      </>
    );
  }

  const { stock: s, score, available, peers } = detail;
  const name = s.name ?? s.symbol;
  // Its last figures are of a company that isn't there any more: what became of it is all there is to say.
  if (detail.became) return <><PageHeader title={name} crumbs={crumbs(name)} sub={`${s.symbol} on NSE until ${chartDay(Date.parse(`${detail.became.last ?? detail.became.on}T12:00:00Z`) / 1000, 'tip')}`} /><BecameCard b={detail.became} /></>;
  const has: Record<CompanyTab, boolean> = {
    score: true, checklist: true, financials: available.financials, holders: available.holders, dividends: available.dividends,
    events: !!available.events, calls: !!available.concall, peers: peers.length > 0, news: true,
  };
  const shown = has[tab] ? tab : 'score';
  const panel = <T,>(what: string, value: Loaded<T>, show: (v: T) => React.ReactNode) =>
    value === undefined ? <Card><SkeletonRows rows={5} what={what} /></Card>
      : value === null ? <Card><ErrorState title={`The ${what} didn’t load`} onRetry={retry} /></Card> : show(value);

  return (
    <>
      <PageHeader title={name} crumbs={crumbs(name)} sub={[`${s.symbol} on NSE`, s.sector_label].filter(Boolean).join(', ')}
        action={<div className="nx-row sp-actions"><WatchButton symbol={s.symbol} /><ButtonLink href={compareHref([s.symbol])} icon="swap">Compare</ButtonLink><ButtonLink href={practiceHref(s.symbol, each !== null ? sharesFor(each, s.price) : null)} variant="primary">Practise buying</ButtonLink></div>} />
      <div className="nx-stack sp">
        <InsolvencyBanner stock={s} />
        <WatchBanner stock={s} />
        {detail.themes?.length ? <p className="nx-note sp-themes">Part of: {detail.themes.map((t, i) => <span key={t.id}>{i ? ', ' : ''}<Link href={themeHref(t.id)} className="nx-text-link">{t.name}</Link></span>)}</p> : null}
        {example ? <p className="nx-note sp-example nx-alone">This is an example company. <button type="button" onClick={openSearch}>Find the one you’re curious about</button></p> : null}
        {business?.about ? <BusinessLead about={business.about} /> : null}
        <div className="sp-top">
          <PriceCard symbol={symbol} detail={detail} year={first} />
          <Card aria-labelledby="score-title">
            <SectionHeader id="score-title" title="StockSense score" tip={<InfoTip term="StockSense score">How the company’s fundamentals compare with others in its sector (70%) and with fixed lines, such as whether it earns more than a bank deposit pays (30%). It describes the business; it doesn’t say whether to buy.</InfoTip>} />
            {score.value === null ? <EmptyState title={s.insolvency?.level === 'stop' ? 'No score while it is in insolvency' : 'No score'}>{score.coverage_note ?? 'Too few of its figures are available.'}</EmptyState> : (
              <>
                <p className="sp-score"><strong className="nx-num">{score.value}</strong><span>of 100</span><LevelBadge verdict={score.verdict} suffix=" fundamentals" /></p>
                <Meter label="Score" value={score.value} min={0} max={100} low={65} high={100} band="Strong, 65 and up" />
                <p className="nx-note">{score.stage_text ? `${score.stage_text} ` : ''}Built from {score.coverage} of {6 - (score.not_applicable?.length ?? 0)} measures.</p>
                <p className="nx-note">It describes the company’s figures{late ? ', at the price shown here' : ' today'}. When we tested past scores, we couldn’t show that they tell you how a share will do.</p>
              </>
            )}
            {s.one_off_gain ? <p className="sp-one-off">{s.one_off_gain.text}</p> : null}
            <Facts items={[
              { label: <>Market value<InfoTip term="Market value">The price of one share times the number of shares: what the whole company {late ? 'cost' : 'costs'}{onDay(late)}.</InfoTip></>, value: fmtCrore(s.market_cap) },
              { label: <>P/E<InfoTip term="P/E">What investors pay for each rupee of a year’s profit.{detail.pe_note ? ` ${detail.pe_note}` : ''}</InfoTip></>, value: s.pe === null ? noPe(s) : <>{fmtNum(s.pe)}×<OneOffMark stock={s} figure="pe" /></> },
              { label: <>Dividend yield<InfoTip term="Dividend yield">A year’s dividends as a share of {dated(late, 'today’s price', d => `the price on ${d}`, 'the price')}.</InfoTip></>, value: s.dividend_yield === null ? '—' : fmtPct(s.dividend_yield) },
            ]} />
            {s.split_up && s.week52_low === null ? <p className="nx-note">A part of it became a company of its own on {chartDay(Date.parse(`${s.split_up}T12:00:00Z`) / 1000, 'tip')}. Before that day prices and dividends were the larger company’s, so there is no year’s range and no yield here.</p> : null}
            {s.price !== null && s.week52_low !== null && s.week52_high !== null && s.week52_high > s.week52_low ? (
              <div className="sp-range">
                <p>Between its lowest and highest price of the {dated(late, 'past year', d => `year to ${d}`, 'past year')}</p>
                <Meter label="Price in its 52-week range" value={s.price} min={s.week52_low} max={s.week52_high} format={wholeRupees} />
              </div>
            ) : null}
          </Card>
        </div>
        {available.business && business === undefined ? <Card><SkeletonRows rows={5} what="what the company does" /></Card>
          : available.business && business === null ? <Card><ErrorState title="What the company does didn’t load" onRetry={retry} /></Card>
          : available.business === undefined ? null : <Fold label="How it earns its money" start={window.location.hash === BUSINESS}><BusinessCard b={business ?? null} /></Fold>}
        {alerts.length ? <Recent alerts={alerts} /> : null}
        <CompanyDates symbol={symbol} />
        <div className="sp-next">
          <Button block onClick={() => { setTab('checklist'); document.getElementById('sp-more')?.scrollIntoView(); }}>Before you buy: seven questions</Button>
          {known ? <p>New to this company? <a href="#words" className="nx-text-link">Read about it in plain words</a>.</p> : null}
          <p className="nx-note">Did someone tell you to buy it? <Link href={tipHref(symbol)} className="nx-text-link">Check the tip</Link> first. Own it, and thinking of selling? Go through <Link href={sellHref({ symbol })} className="nx-text-link">Before you sell</Link>.</p>
        </div>
        <div id="sp-more"><Tabs name="company" label={`More about ${name}`} tabs={COMPANY_TABS.filter(t => has[t.id])} value={shown} onChange={setTab} /></div>
        <TabPanel name="company" value={shown}>
          {shown === 'score' ? <ScorePanel score={score} peNote={detail.pe_note} /> : null}
          {shown === 'checklist' ? <ChecklistPanel stock={s} score={score} data={data} available={available} /> : null}
          {shown === 'financials' ? panel('results', data.fin, v => <FinancialsPanel fin={v} name={name} stock={s} />) : null}
          {shown === 'holders' ? panel('shareholding', data.holders, v => <HoldersPanel h={v} />) : null}
          {shown === 'dividends' ? panel('dividends', data.divs, v => <DividendsPanel d={v} name={name} />) : null}
          {shown === 'events' ? panel('filings', data.events, v => <FilingsPanel e={v} name={name} />) : null}
          {shown === 'calls' ? panel('earnings call', data.call, v => <CallPanel c={v} name={name} />) : null}
          {shown === 'peers' ? <PeersPanel stock={s} peers={peers} /> : null}
          {shown === 'news' ? panel('headlines', data.news, v => <NewsPanel items={v} name={name} />) : null}
        </TabPanel>
      </div>
    </>
  );
}

function LoadingPage({ symbol }: { symbol: string }) {
  const known = useKnown();
  return (
    <>
      <PageHeader title={known?.name ?? symbol} crumbs={crumbs(known?.name ?? symbol)} sub={known?.sub ?? 'Loading…'} />
      <div className="nx-room"><Loading what={symbol}>
        <div className="sp-top">
          <Card><Skeleton w={180} h={42} /><div style={{ height: 24 }} /><Skeleton h={344} /></Card>
          <Card><Skeleton w="60%" h={20} /><div style={{ height: 20 }} /><Skeleton w={120} h={42} /><div style={{ height: 20 }} /><Skeleton h={150} /></Card>
        </div>
      </Loading></div>
    </>
  );
}

function WatchButton({ symbol }: { symbol: string }) {
  const { has, toggle, full } = useWatchlist();
  const on = has(symbol);
  return (
    <Button icon="star" aria-pressed={on} data-on={on || undefined} disabled={!on && full} title={!on && full ? 'Your watchlist is full' : undefined}
      onClick={() => { toggle(symbol); toast(on ? `${symbol} removed from your watchlist` : `${symbol} added to your watchlist`, { label: 'Undo', run: () => toggle(symbol) }); }}>
      {on ? 'Watching' : 'Watch'}
    </Button>
  );
}

const RANGES = [
  { id: '1mo', label: '1M', name: 'One month', words: 'past month' }, { id: '6mo', label: '6M', name: 'Six months', words: 'past six months' },
  { id: '1y', label: '1Y', name: 'One year', words: 'past year' }, { id: '5y', label: '5Y', name: 'Five years', words: 'past five years' },
] as const;
type Range = typeof RANGES[number]['id'];
const rupees = (v: number) => fmtRupees(v, 2);
// Whole rupees, except on very cheap shares, where every label would read the same.
const wholeRupees = (v: number) => fmtRupees(v, Math.abs(v) < 20 ? 2 : 0);
const chartDay = (t: string | number, place: 'axis' | 'tip') => new Date(Number(t) * 1000).toLocaleDateString('en-IN', place === 'tip' ? { day: 'numeric', month: 'short', year: 'numeric' } : { month: 'short', year: '2-digit' });
const chartDayShort = (t: string | number, place: 'axis' | 'tip') => new Date(Number(t) * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(place === 'tip' ? { year: 'numeric' } : {}) });

function PriceCard({ symbol, detail, year }: { symbol: string; detail: StockDetail; /** The first year of prices, already on its way. */ year: Promise<History | null> | null }) {
  const s = detail.stock;
  const late = useLate();
  const [range, setRange] = useState<Range>('1y');
  const tall = useWide() ? 344 : 220; // on a phone the price shouldn't push everything else a screen down
  const [got, setGot] = useState<{ range: Range; history: History | null } | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    const ask = () => api.history(symbol, range, ctl.signal);
    (range === '1y' && year ? year.then(h => h ?? ask()) : ask()).then(history => { if (!ctl.signal.aborted) setGot({ range, history }); });
    return () => ctl.abort();
  }, [symbol, range, year]);

  const points = got?.history?.points ?? [], paid = got?.history?.dividends ?? [];
  const past = RANGES.find(r => r.id === (got?.range ?? range))!.words;
  const words = dated(late, past, d => past.replace('past ', '') + ` to ${d}`, past);
  const parted = partedInChart(points, s.split_up);
  const change = points.length > 1 && !parted ? (points[points.length - 1].close / points[0].close - 1) * 100 : null;
  const starts = got?.history?.starts, span = starts ? sinceDay(starts) : `over the ${words}`;
  const about = dividendNote(paid, words, change, got?.history?.with_dividends_pct ?? null);
  return (
    <Card aria-label="Price">
      <div className="sp-price">
        <div>
          <p className="sp-price-now"><Price value={s.price} /></p>
          <p className="sp-price-move"><Change pct={s.change_pct} period={dated(late, 'on the day', d => `on ${d}`, '')} />{change === null ? null : <Change pct={change} digits={1} period={span} />}</p>
          {s.stale ? <p className="nx-note">Not refreshed recently{s.updated_at ? `, last on ${new Date(s.updated_at.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}.</p> : null}
        </div>
        <Segmented label="Period" value={range} onChange={setRange} options={RANGES.map(({ id, label, name }) => ({ id, label, name }))} />
      </div>
      <div aria-busy={got?.range !== range} className="sp-chart">
        {!got ? <Loading what="the price chart"><Skeleton h={tall} /></Loading>
          : got.history === null ? <div style={{ minHeight: tall }}><ErrorState title="The price history didn’t load">Try another period, or come back in a minute.</ErrorState></div>
          : <LineChart height={tall} x={points.map(p => p.t)} series={[{ label: 'Closing price', values: points.map(p => p.close) }]} format={rupees} formatAxis={wholeRupees} marks={dividendMarks(points, paid)}
              formatX={got.range === '1y' || got.range === '5y' ? chartDay : chartDayShort} summary={`Closing price ${span}${change === null ? '' : `: ${change < 0 ? 'down' : 'up'} ${Math.abs(change).toFixed(1)}%`}`} />}
      </div>
      {parted ? <p className="nx-note">The fall on {chartDay(Date.parse(`${s.split_up}T12:00:00Z`) / 1000, 'tip')} is a part of it leaving to be a company of its own. Owners usually got shares of that. So we give no change {span}.</p> : null}
      {about && !parted ? <p className="nx-note">{about}</p> : null}
      {starts ? <p className="nx-note">{startNote(starts)}</p> : null}
    </Card>
  );
}

function alertTone(a: Alert): BadgeTone {
  if (a.kind === 'price_move' || a.kind === 'big_deal') return (a.value ?? 0) >= 0 ? 'gain' : 'loss';
  return a.kind === 'pledge_change' && (a.value ?? 0) >= 0 ? 'alert' : 'neutral';
}

function Recent({ alerts }: { alerts: Alert[] }) {
  return (
    <Card>
      <SectionHeader title="The last two weeks" />
      <ul className="nx-list sp-recent">
        {alerts.slice(0, 6).map((a, i) => {
          const tone = alertTone(a);
          return (
            <li key={`${a.date}-${a.kind}-${i}`}>
              <span className="nx-note">{new Date(a.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
              <Badge tone={tone} icon={tone === 'gain' ? 'arrow-up' : tone === 'loss' ? 'arrow-down' : undefined}>{ALERT_LABEL[a.kind] ?? a.kind}</Badge>
              <span>{a.text}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
