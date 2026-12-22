// Whether NSE is trading, and how old the prices on screen are. Pure, tested in lib/market.test.ts.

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

/** Inside normal trading hours: Monday to Friday, 09:15 to 15:30 IST. Exchange holidays aren't known here. */
export function inSession(d: Date): boolean {
  const { weekday, minutes } = ist(d);
  return weekday >= 1 && weekday <= 5 && minutes >= OPEN_MIN && minutes < CLOSE_MIN;
}

/** The day whose closing price a quote carries, or null when it was taken during a session. A quote read at
 *  night, before the open or at a weekend is still the last weekday's close. */
export function closeDay(at: Date): Date | null {
  if (inSession(at)) return null;
  const DAY = 86_400_000;
  let d = ist(at).minutes < OPEN_MIN ? new Date(at.getTime() - DAY) : at;
  while (ist(d).weekday === 0 || ist(d).weekday === 6) d = new Date(d.getTime() - DAY);
  return d;
}

export interface MarketStatus { open: boolean; label: string; prices: string; title: string }

const fmt = (d: Date, withTime: boolean) => d.toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
});

/** The top-bar badge: the session by the clock, and when the prices shown were taken. */
export function marketStatus(now: Date, asOf: string | null | undefined): MarketStatus {
  const open = inSession(now);
  const at = parseTime(asOf);
  const closed = at && closeDay(at);
  const sameDay = at ? ist(at).date === ist(now).date : false;
  const prices = !at ? '' : closed ? `Close ${fmt(closed, false)}` : `Prices ${fmt(at, true)}`;
  const label = open ? 'Market open' : 'Market closed';
  const title = [
    open ? 'NSE is in its normal trading hours (09:15–15:30 IST, Monday to Friday).'
      : 'NSE trades 09:15–15:30 IST, Monday to Friday.',
    'It is also closed on exchange holidays.',
    at ? (closed ? `Prices shown are the closing prices of ${fmt(closed, false)}.`
      : `Prices shown were taken at ${fmt(at, true)} IST${sameDay ? '' : ', on an earlier day'}.`) : '',
  ].filter(Boolean).join(' ');
  return { open, label, prices, title };
}
