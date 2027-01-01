'use client';
// What is coming up: results, dividends, splits, IPOs and RBI decisions, day by day. Dates and wording come from lib/calendar.ts.
import { Link } from '../../ui/Link';
import { useEffect, useMemo, useState } from 'react';
import { api, type Calendar, type CalendarEvent } from '@/lib/api';
import { BUDGET_HREF, budgetEvent, budgetLine } from '@/lib/budget';
import { byDay, CALENDAR_LABEL, dayLabel, forWatchlist, icsFileName, icsFor, nextHoliday, todayIST } from '@/lib/calendar';
import { companyHref } from '@/lib/company';
import { useWatchlist } from '@/lib/watchlist';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';
import '../calendar.css';

const FIRST = 6;

function saveFile(e: CalendarEvent) {
  const url = URL.createObjectURL(new Blob([icsFor(e)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = icsFileName(e);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Events by day, each opening to what it means. `one` leaves the company out when they all belong to it. */
function Days({ events, today, one }: { events: CalendarEvent[]; today: string; one?: boolean }) {
  return (
    <ol className="cal-days">
      {byDay(events, today).map(d => {
        const near = d.when === 'Today' || d.when === 'Tomorrow';
        return (
          <li key={d.date}>
            <h3>{near ? `${d.when}, ` : ''}{dayLabel(d.date, today)}</h3>
            <ul className="nx-list">
              {d.events.map((e, i) => {
                const label = CALENDAR_LABEL[e.kind] ?? e.kind;
                return (
                  <li key={`${e.kind}-${e.symbol ?? e.company}-${i}`}>
                    <Disclosure plain summary={
                      <span className="cal-event">
                        <span className="cal-name">{one ? label : e.company ?? e.symbol ?? 'Market'}{one ? null : <small>{label}</small>}</span>
                        {e.confirmed ? null : <Badge>Expected</Badge>}
                      </span>
                    }>
                      <p>{e.detail}</p>
                      {e.confirmed ? null : <p className="nx-note">This date is worked out from a filing or the usual timetable, so it may change.</p>}
                      <div className="nx-row cal-actions">
                        <Button size="sm" onClick={() => saveFile(e)}>Add to my calendar</Button>
                        {!one && e.symbol && e.known !== false && !e.kind.startsWith('ipo') ? <Link href={companyHref(e.symbol)}>About the company</Link> : null}
                        {e.kind === 'budget' ? <Link href={BUDGET_HREF}>What a Budget can change</Link> : null}
                        {e.source_url ? <a href={e.source_url} target="_blank" rel="noopener noreferrer">Source<span className="nx-sr"> (opens in a new tab)</span></a> : null}
                      </div>
                    </Disclosure>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** The home page's card: the watched companies' dates first, or the whole market's. */
export function ComingUp() {
  const { list } = useWatchlist();
  const [today] = useState(() => todayIST());
  const [doc, setDoc] = useState<Calendar | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<'mine' | 'market' | null>(null);
  const [shown, setShown] = useState(FIRST);
  useEffect(() => {
    const ctl = new AbortController();
    api.calendar({ from: today, limit: 500 }, ctl.signal).then(d => { if (!ctl.signal.aborted) setDoc(d); });
    return () => ctl.abort();
  }, [today, attempt]);

  const mine = useMemo(() => forWatchlist(doc?.events ?? [], list, false), [doc, list]);
  // Start with the reader's own companies when one of them has a date.
  const scope = picked ?? (mine.length ? 'mine' : 'market');
  const budget = budgetEvent(today), line = budgetLine(today);
  const all = doc?.events ?? [];
  // The Budget isn't in the calendar's file: its day, and whether it is official, are kept with the rules it can change.
  const market = budget && all.length ? [...all.filter(e => e.date < budget.date), budget, ...all.filter(e => e.date >= budget.date)] : all;
  const events = scope === 'mine' ? mine : market;
  const more = events.length - shown;
  const shut = nextHoliday(doc?.events ?? [], today);

  return (
    <Card>
      <SectionHeader title="Coming up" sub="Results, dividends, IPOs and rate decisions. Open one to see what it means."
        action={list.length ? <Segmented label="Whose dates" value={scope} onChange={s => { setPicked(s); setShown(FIRST); }} options={[{ id: 'mine', label: 'Mine', name: 'Companies on my watchlist' }, { id: 'market', label: 'All', name: 'The whole market' }]} /> : undefined} />
      {shut ? <p className="nx-note">The market is shut {shut.date === today ? 'today' : `on ${dayLabel(shut.date, today)}`} for {shut.company ?? 'a holiday'}.</p> : null}
      {line ? <p className="nx-note cal-budget">{line} <Link className="nx-text-link" href={BUDGET_HREF}>What it can change, and what to do that day</Link></p> : null}
      {doc === undefined ? <SkeletonRows rows={5} what="the calendar" />
        : doc === null ? <ErrorState title="The calendar didn’t load" onRetry={() => { setDoc(undefined); setAttempt(a => a + 1); }} />
        : !events.length ? (
          <EmptyState title={scope === 'mine' ? 'No dates announced for your companies' : 'Nothing announced yet'}>
            {scope === 'mine' ? 'Companies usually announce results and dividends a week or two ahead.' : 'New dates are added every evening.'}
          </EmptyState>
        ) : (
          <>
            <Days events={events.slice(0, shown)} today={today} />
            {more > 0 ? <Button size="sm" variant="quiet" onClick={() => setShown(n => n + 10)}>Show {Math.min(10, more)} more</Button> : null}
          </>
        )}
    </Card>
  );
}

/** A company page's card. Nothing shows when no date is announced: that is normal, not an error. */
export function CompanyDates({ symbol }: { symbol: string }) {
  const [today] = useState(() => todayIST());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  useEffect(() => {
    const ctl = new AbortController();
    api.calendar({ symbols: symbol, from: today, limit: 20 }, ctl.signal).then(d => { if (!ctl.signal.aborted) setEvents(d?.events ?? []); });
    return () => ctl.abort();
  }, [symbol, today]);
  if (!events.length) return null;
  return (
    <Card>
      <SectionHeader title="Coming up" />
      <Days events={events} today={today} one />
    </Card>
  );
}
