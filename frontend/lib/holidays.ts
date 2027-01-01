// Fetches the days NSE is shut from the calendar, for lib/market.ts. Without it only the fixed-date holidays are known.
import { api } from './api';
import { addHolidays, addSessions } from './market';

const AGAIN_MS = 6 * 3_600_000;
let fetched = 0;

export async function loadHolidays(): Promise<void> {
  if (Date.now() - fetched < AGAIN_MS) return;
  fetched = Date.now();
  const doc = await api.calendar({ kinds: 'holiday' });
  if (!doc) { fetched = 0; return; }
  addHolidays(doc.events.map(e => ({ date: e.date, name: e.company ?? 'an exchange holiday' })));
  addSessions(doc.sessions ?? []);
}
