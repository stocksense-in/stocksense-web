// Whether NSE is trading, and how old the prices on screen are. Pure, tested in lib/market.test.ts.

import { dayMonth } from './dates.ts';

const IST_OFFSET_MIN = 330;
export const OPEN_MIN = 9 * 60 + 15; // 09:15 IST
export const CLOSE_MIN = 15 * 60 + 30; // 15:30 IST

/** A timestamp from the API. Quotes come without a zone and are UTC; news carries its own offset. */
export function parseTime(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const s = /[zZ]|[+-]\d\d:?\d\d$/.test(iso) || !iso.includes('T') ? iso : `${iso}Z`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Day of week, minutes since midnight, and date (YYYY-MM-DD), in India. */
export function ist(d: Date): { weekday: number; minutes: number; date: string } {
  const t = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return { weekday: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), date: t.toISOString().slice(0, 10) };
}

// Weekdays NSE is shut. These five fall on the same date every year; the rest come from the calendar (lib/holidays.ts).
const FIXED: Record<string, string> = {
  '01-26': 'Republic Day', '05-01': 'Maharashtra Day', '08-15': 'Independence Day', '10-02': 'Mahatma Gandhi Jayanti', '12-25': 'Christmas',
};
const listed = new Map<string, string>();
const extra = new Set<string>();

/** Adds the exchange's own holidays, by date (YYYY-MM-DD). */
export function addHolidays(days: { date: string; name: string }[]): void {
  for (const d of days) listed.set(d.date, d.name);
}

/** Adds weekend days and holidays on which shares traded all the same: a Budget on a Sunday, the hour on Diwali. */
export function addSessions(days: string[]): void {
  for (const d of days) extra.add(d);
}

const muhurat = (name: string | null): boolean => /laxmi pujan/i.test(name ?? '');

/** The holiday NSE is shut for on this day in India, or null. Weekends aren't holidays. */
export function holiday(d: Date): string | null {
  const { weekday, date } = ist(d);
  return weekday === 0 || weekday === 6 ? null : listed.get(date) ?? FIXED[date.slice(5)] ?? null;
}

/** Inside normal trading hours: Monday to Friday, 09:15 to 15:30 IST, except exchange holidays. */
export function inSession(d: Date): boolean {
  const { weekday, minutes } = ist(d);
  return weekday >= 1 && weekday <= 5 && minutes >= OPEN_MIN && minutes < CLOSE_MIN && !holiday(d);
}

/** The day whose closing price a quote carries, or null when it was taken during a session. A quote read at
 *  night, before the open, at a weekend or on a holiday is still the last session's close. */
export function closeDay(at: Date): Date | null {
  if (inSession(at)) return null;
  const DAY = 86_400_000;
  let d = ist(at).minutes < OPEN_MIN ? new Date(at.getTime() - DAY) : at;
  while (!extra.has(ist(d).date) && (ist(d).weekday === 0 || ist(d).weekday === 6 || holiday(d))) d = new Date(d.getTime() - DAY);
  return d;
}

export interface MarketStatus { open: boolean; label: string; prices: string; title: string }

/** "11 Dec" or "11 Dec, 10:07", in India. */
export const inIndia = (d: Date, withTime: boolean): string => {
  const t = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return dayMonth(t) + (withTime ? `, ${t.toISOString().slice(11, 16)}` : '');
};

/** The top-bar badge: the session by the clock, and when the prices shown were taken. */
export function marketStatus(now: Date, asOf: string | null | undefined): MarketStatus {
  const open = inSession(now);
  const at = parseTime(asOf);
  const closed = at && closeDay(at);
  const sameDay = at ? ist(at).date === ist(now).date : false;
  const prices = !at ? '' : closed ? `Close ${inIndia(closed, false)}` : `Prices ${inIndia(at, true)}`;
  const shutFor = holiday(now);
  const label = open ? 'Market open' : shutFor ? 'Market holiday' : 'Market closed';
  const title = [
    open ? 'NSE is in its normal trading hours (09:15–15:30 IST, Monday to Friday).'
      : muhurat(shutFor) ? `No normal trading today: ${shutFor}. NSE opens only for about an hour, called Muhurat trading.`
      : shutFor ? `NSE is shut today: ${shutFor}.`
      : 'NSE trades 09:15–15:30 IST, Monday to Friday, except on exchange holidays.',
    at ? (closed ? `Prices shown are the closing prices of ${inIndia(closed, false)}.`
      : `Prices shown were taken at ${inIndia(at, true)} IST${sameDay ? '' : ', on an earlier day'}.`) : '',
  ].filter(Boolean).join(' ');
  return { open, label, prices, title };
}
