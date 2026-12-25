'use client';
// "Something big is in the news. Does it matter for Indian shares?" Headlines beside what sectors did after
// similar events since 2012. The page never says what to do about either.
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AnalogueCell, AnalogueDetail, Analogues, Geopolitics } from '@/lib/api';
import { api, timeAgo } from '@/lib/api';
import { PATHS } from '@/lib/nav';
import { averageWords, casesWords, daysWords, eventWhen, FEW_CASES, mentioned, pickView, plainRule, points, scaleFor, splitSectors } from '@/lib/worldNews';
import { PageHeader } from '../shell/Shell';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Select } from '../ui/Field';
import { Meter } from '../ui/Meter';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../ui/State';
import { Segmented } from '../ui/Tabs';
import { InfoTip } from '../ui/Tooltip';
import './geo.css';

/** undefined while loading, null when it couldn't be loaded. */
type Loaded<T> = T | null | undefined;

const HEADLINES = 30, FIRST = 5;

export function GeoPage() {
  const [geo, setGeo] = useState<Loaded<Geopolitics>>(undefined);
  const [study, setStudy] = useState<Loaded<Analogues>>(undefined);
  const [geoTry, setGeoTry] = useState(0);
  const [studyTry, setStudyTry] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    api.geopolitics(HEADLINES, ctl.signal).then(g => { if (!ctl.signal.aborted) setGeo(g); });
    return () => ctl.abort();
  }, [geoTry]);
  useEffect(() => {
    const ctl = new AbortController();
    api.analogues(ctl.signal).then(s => { if (!ctl.signal.aborted) setStudy(s); });
    return () => ctl.abort();
  }, [studyTry]);

  const retryNews = () => { setGeo(undefined); setGeoTry(n => n + 1); };
  const retryStudy = () => { setStudy(undefined); setStudyTry(n => n + 1); };

  return (
    <>
      <PageHeader title="World news" sub="Most headlines matter less to your investments than they seem to." />
      <div className="gp">
        <Mentioned geo={geo} retry={retryNews} history={study !== null} />
        <Card className="gp-history" aria-labelledby="gp-history">
          <SectionHeader id="gp-history" title="What happened last time" sub="Choose an event to see which sectors moved differently from the market afterwards." />
          {study === undefined ? <SkeletonRows rows={8} what="past events" />
            : !study?.events.length ? <ErrorState title="The history isn’t loading" onRetry={retryStudy}>{geo ? 'Today’s headlines still work.' : 'Check your connection and try again.'}</ErrorState>
            : <History study={study} />}
        </Card>
        {geo === null ? null : <Headlines geo={geo} />}
      </div>
    </>
  );
}

function Mentioned({ geo, retry, history }: { geo: Loaded<Geopolitics>; retry: () => void; history: boolean }) {
  const sectors = mentioned(geo?.exposure ?? []);
  const row = (s: { sector: string; headlines: number }) => (
    <li key={s.sector}><span>{s.sector}</span><span className="nx-num">{s.headlines} headline{s.headlines === 1 ? '' : 's'}</span></li>
  );
  return (
    <Card className="gp-today" aria-labelledby="gp-today">
      <SectionHeader id="gp-today" title="In today’s news" sub={geo === null ? undefined : `Sectors the headlines mention most.${geo ? ` Updated ${timeAgo(geo.updated_at)}.` : ''}`} />
      {geo === undefined ? <Loading what="today’s news"><Skeleton h={20} /><Skeleton w="80%" h={20} /><Skeleton w="60%" h={20} /><Skeleton w="40%" h={28} /><Skeleton w="90%" h={20} /></Loading>
        : geo === null ? <ErrorState title="Today’s headlines aren’t loading" onRetry={retry}>{history ? 'The history on this page still works.' : 'Check your connection and try again.'}</ErrorState>
        : !sectors.length ? <p className="nx-prose">Nothing in today’s headlines points at a particular sector.</p>
        : (
          <>
            <ul className="gp-count">{sectors.slice(0, 3).map(row)}</ul>
            {sectors.length > 3 ? <Disclosure summary={`${sectors.length - 3} more sectors`}><ul className="gp-count">{sectors.slice(3).map(row)}</ul></Disclosure> : null}
            <p className="nx-note">Being mentioned doesn’t mean a sector will move.</p>
          </>
        )}
    </Card>
  );
}

function Headlines({ geo }: { geo: Geopolitics | undefined }) {
  const [all, setAll] = useState(false);
  const events = geo?.events ?? [];
  return (
    <Card className="gp-headlines" aria-labelledby="gp-headlines">
      <SectionHeader id="gp-headlines" title="Headlines" />
      {geo === undefined ? <SkeletonRows rows={5} what="headlines" />
        : !events.length ? <EmptyState title="No world headlines right now">They refresh through the day.</EmptyState>
        : (
          <>
            <ul className="nx-list gp-news">
              {events.slice(0, all ? undefined : FIRST).map(e => (
                <li key={e.link}>
                  <a href={e.link} target="_blank" rel="noopener noreferrer">{e.title}<span className="nx-sr"> (opens in a new tab)</span></a>
                  <p>{[e.source, timeAgo(e.published)].filter(Boolean).join(', ')}</p>
                </li>
              ))}
            </ul>
            {events.length > FIRST && !all ? <Button size="sm" variant="quiet" onClick={() => setAll(true)}>Show {events.length - FIRST} more</Button> : null}
          </>
        )}
    </Card>
  );
}

function History({ study }: { study: Analogues }) {
  const params = useSearchParams();
  const { event, days } = pickView(study.events, study.horizons_days, params?.get('event') ?? null, params?.get('days') ?? null);
  const code = event?.code;
  const [detail, setDetail] = useState<{ code: string; data: AnalogueDetail | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!code) return;
    const ctl = new AbortController();
    api.analogue(code, ctl.signal).then(data => { if (!ctl.signal.aborted) setDetail({ code, data }); });
    return () => ctl.abort();
  }, [code, attempt]);

  if (!event) return null;
  const go = (e: string, d: number) => window.history.replaceState(null, '', `${PATHS.geo}?event=${encodeURIComponent(e)}&days=${d}`);
  const current = detail?.code === code;
  const data = detail?.data;
  const share = study.notable_share[String(days)];

  return (
    <div className="nx-stack gp-body">
      <div className="gp-pick">
        <Select label="When" value={event.code} onChange={e => go(e, days)} options={study.events.map(e => ({ id: e.code, label: eventWhen(e) }))} />
        <div className="nx-field">
          <span className="nx-label">After this many trading days</span>
          <Segmented label="Trading days after the event" value={String(days)} onChange={d => go(event.code, Number(d))}
            options={study.horizons_days.map(h => ({ id: String(h), label: String(h), name: daysWords(h) }))} />
        </div>
      </div>
      <p className="nx-prose">
        Happened <strong>{event.occurrences} times</strong>{event.first && event.last ? ` between ${event.first.slice(0, 4)} and ${event.last.slice(0, 4)}` : ''}. What counts: {plainRule(event.rule)}
      </p>
      {current && data === null ? <ErrorState title="This event’s history didn’t load" onRetry={() => { setDetail(null); setAttempt(n => n + 1); }}>The other events may still work.</ErrorState>
        : !data ? <SkeletonRows rows={3} what="sector results" />
        : <Results cells={data.sectors} days={days} benchmark={study.benchmark} busy={!current} />}
      <p className="nx-prose">What happened before, not what will happen. If you’re investing for years, you rarely need to act on the news.</p>
      <Disclosure summary="How this works">
        <div className="nx-stack gp-how">
          <p><strong>Choosing events.</strong> Each event is a fixed rule, such as a price moving by a set amount in a day, checked on every day from {study.data_from.slice(0, 4)} to {study.data_through.slice(0, 4)}. Repeats within 10 trading days count once.</p>
          <p><strong>Measuring sectors.</strong> We take each sector’s return after the event and subtract {study.benchmark}’s over the same days, starting from the last Indian close on or before it. A sector “moved clearly” when the likely range of that gap leaves out what is normal for the sector on any day.</p>
          {share !== undefined ? <p><strong>Chance.</strong> {(share * 100).toFixed(0)}% of all results look clear after {daysWords(days)}; chance alone would give about 5%. So some of what you see here is luck.</p> : null}
          <p><strong>Matching headlines to sectors.</strong> Simple keyword rules do it: a story that mentions oil counts for oil and gas, and for airlines. They can’t tell good news from bad, and a story can count for several sectors.</p>
          <p><strong>What’s left out.</strong> Anything else that happened on the same days, dividends, costs and tax.</p>
        </div>
      </Disclosure>
    </div>
  );
}

function Results({ cells, days, benchmark, busy }: { cells: AnalogueCell[]; days: number; benchmark: string; busy: boolean }) {
  const { clear, unclear } = splitSectors(cells, days);
  const span = scaleFor([...clear, ...unclear]);
  const few = Math.min(...clear.map(c => c.n));
  return (
    <div className="gp-results" aria-busy={busy}>
      <p className="nx-sr" role="status">{busy ? '' : `After ${daysWords(days)}, ${clear.length || 'no'} of ${clear.length + unclear.length} sectors moved clearly.`}</p>
      {clear.length ? (
        <>
          <h3>Moved clearly
            <InfoTip term="The likely range">The average move could really be anywhere in this range. If it crosses the middle line, we can’t say which way the sector goes.</InfoTip>
          </h3>
          <ul className="nx-list">{clear.map(c => <Sector key={c.sector} c={c} span={span} benchmark={benchmark} />)}</ul>
          {few < FEW_CASES ? <p className="nx-note">Only {few} cases: treat this as a hint.</p> : null}
          <p className="nx-note">With this many sectors, some will look clear by chance.</p>
        </>
      ) : <p className="nx-prose"><strong>No sector moved clearly after this.</strong> That’s common.</p>}
      {unclear.length ? (
        <Disclosure summary={`No clear pattern in ${unclear.length} sectors`}>
          <p className="nx-note">Their moves after this event were no different from an ordinary day’s, as far as we can tell.</p>
          <ul className="nx-list">{unclear.map(c => <Sector key={c.sector} c={c} span={span} benchmark={benchmark} quiet />)}</ul>
        </Disclosure>
      ) : null}
    </div>
  );
}

function Sector({ c, span, benchmark, quiet }: { c: AnalogueCell; span: number; benchmark: string; quiet?: boolean }) {
  const dir = quiet || points(c.mean_excess_pct) === '0.0' ? undefined : c.mean_excess_pct > 0 ? 'up' : 'down';
  return (
    <li className="gp-row">
      <div>
        <h4>{c.sector}</h4>
        <p><span className="nx-change" data-dir={dir}><span className="nx-num">{averageWords(c.mean_excess_pct, benchmark)}</span></span>, {casesWords(c)}</p>
      </div>
      <div className="gp-range">
        <Meter label={`${c.sector}, average points against ${benchmark}`} value={c.mean_excess_pct} min={-span} max={span} mid={0}
          low={c.ci_low_pct} high={c.ci_high_pct} format={points} ends={[`${span} behind`, `${span} ahead`]} band="Likely range" />
        <p className="nx-sr">Average {points(c.mean_excess_pct)} points, likely between {points(c.ci_low_pct)} and {points(c.ci_high_pct)}.</p>
      </div>
    </li>
  );
}
