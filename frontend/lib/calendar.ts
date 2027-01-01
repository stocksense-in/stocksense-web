// The investor calendar's logic: which day it is in India, how far off an event is, whose events they
// are, and the text of a calendar file. Pure and tested; screens fetch with `api.calendar`.
import type { CalendarEvent } from './api';

const DAY_MS = 86_400_000;

/** What happens on the day, in a few words. Dividends, splits, bonuses and rights are dated by their ex-date. */
export const CALENDAR_LABEL: Record<string, string> = {
  results: 'Results', dividend: 'Dividend (ex-date)', split: 'Share split (ex-date)', bonus: 'Bonus shares (ex-date)',
  rights: 'Rights issue (ex-date)', ipo_open: 'IPO opens', ipo_close: 'IPO closes', ipo_listing: 'Shares list',
  rbi_policy: 'RBI rate decision', holiday: 'Share market shut', budget: 'Tax rules can change',
};

export type When = 'Earlier' | 'Yesterday' | 'Today' | 'Tomorrow' | 'This week' | 'Next week' | 'Later';

export interface CalendarDay { date: string; when: When; events: CalendarEvent[] }

/** Today's date in India (YYYY-MM-DD), wherever the reader or the server is. */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const addDays = (date: string, days: number) => new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
/** Weeks since a fixed Monday (1 Jan 1970 was a Thursday). */
const weekNumber = (date: string) => Math.floor((dayNumber(date) + 3) / 7);

export function whenLabel(date: string, today: string = todayIST()): When {
  const away = dayNumber(date) - dayNumber(today);
  if (away < -1) return 'Earlier';
  if (away === -1) return 'Yesterday';
  if (away === 0) return 'Today';
  if (away === 1) return 'Tomorrow';
  const weeks = weekNumber(date) - weekNumber(today);
  return weeks === 0 ? 'This week' : weeks === 1 ? 'Next week' : 'Later';
}

/** "Mon 28 Dec", with the year when it isn't today's. */
export function dayLabel(date: string, today: string = date): string {
  const d = new Date(`${date}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
  const label = `${part({ weekday: 'short' })} ${d.getUTCDate()} ${part({ month: 'short' })}`;
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.slice(0, 4)}`;
}

/** Events by day, soonest first; the API's order is kept within a day. */
export function byDay(events: CalendarEvent[], today: string = todayIST()): CalendarDay[] {
  const days = new Map<string, CalendarEvent[]>();
  for (const e of events) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, when: whenLabel(date, today), events: list }));
}

/** The watched companies' events, plus RBI decisions and market holidays, which touch every company, unless `market` is false. */
export function forWatchlist(events: CalendarEvent[], symbols: string[], market = true): CalendarEvent[] {
  const watched = new Set(symbols.map((s) => s.toUpperCase()));
  return events.filter((e) => (e.symbol ? watched.has(e.symbol) : market && (e.kind === 'rbi_policy' || e.kind === 'holiday')));
}

/** The first market holiday from today to `days` ahead: worth saying before the list, whoever's dates are shown. */
export function nextHoliday(events: CalendarEvent[], today: string = todayIST(), days = 10): CalendarEvent | null {
  return events.filter(e => e.kind === 'holiday' && e.date >= today && e.date <= addDays(today, days))
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

// ── calendar files ──────────────────────────────────────────────────────────

const escapeText = (text: string) => text.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** iCalendar lines hold at most 75 bytes; longer ones continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) {
      lines.push(current);
      current = ' ';
      size = 1;
    }
    current += ch;
    size += bytes;
  }
  return [...lines, current].join('\r\n');
}

const slug = (e: CalendarEvent) => e.symbol ?? ((e.company ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'market');

/** One event as the text of an .ics file: an all-day entry any calendar app can add. */
export function icsFor(e: CalendarEvent, now: Date = new Date()): string {
  const compact = (date: string) => date.replaceAll('-', '');
  const label = CALENDAR_LABEL[e.kind] ?? e.kind;
  const name = e.symbol ?? e.company;
  // "GAIL: dividend (ex-date)", but IPO and RBI keep their capitals
  const what = /^(IPO|RBI)/.test(label) ? label : label[0].toLowerCase() + label.slice(1);
  const notes = [e.detail, e.confirmed ? '' : 'Expected date: check the source for changes.', e.source_url ?? ''].filter(Boolean).join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StockSense//Investor calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.kind}-${slug(e)}-${compact(e.date)}@stocksense`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(e.date)}`,
    `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
    `SUMMARY:${escapeText(name ? `${name}: ${what}` : label)}`,
    `DESCRIPTION:${escapeText(notes)}`,
    `STATUS:${e.confirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
    'TRANSP:TRANSPARENT', // the day stays free in the reader's calendar
    'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}

export const icsFileName = (e: CalendarEvent) => `${slug(e).toLowerCase()}-${e.kind}-${e.date}.ics`;
