// Dates in words, for any page. Tested in lib/dates.test.ts. The months are written out here because a browser reads its whole calendar data the first
// time a page asks it for a date in words (toLocaleDateString), and on a cheap phone the page stands still for a seventh of a second meanwhile.
// Every page shows such a date in its header.

/** As a browser writes them for India, "Sept" included. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

/** "11 Dec", by the calendar of UTC: for a day, make the date at midnight UTC. */
export const dayMonth = (d: Date): string => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
/** "Dec 2026" */
export const monthYear = (d: Date): string => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

/** "2026-12-11" → "11 Dec 2026". */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${dayMonth(d)} ${d.getUTCFullYear()}`;
}
