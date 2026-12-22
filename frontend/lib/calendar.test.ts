// node --test lib/calendar.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { byDay, dayLabel, forWatchlist, icsFor, icsFileName, todayIST, whenLabel, nextHoliday } from './calendar.ts';
import type { CalendarEvent } from './api.ts';

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  date: '2026-12-28', kind: 'dividend', symbol: 'GAIL', company: 'GAIL (India) Limited',
  detail: 'Dividend of ₹5 a share: own it before this date to get it (last trading day: Thu 24 Dec).',
  amount: 5, last_day: '2026-12-24', confirmed: true, source_url: 'https://nse/letter.pdf', ...over,
});

test('today is the day in India, not on the server', () => {
  assert.equal(todayIST(new Date('2026-12-22T18:29:00Z')), '2026-12-22'); // 23:59 IST
  assert.equal(todayIST(new Date('2026-12-22T18:30:00Z')), '2026-12-23'); // midnight IST
});

test('labels run from today to later; the week ends on Sunday', () => {
  const today = '2026-12-22'; // a Tuesday
  const label = (d: string) => whenLabel(d, today);
  assert.equal(label('2026-12-22'), 'Today');
  assert.equal(label('2026-12-23'), 'Tomorrow');
  assert.equal(label('2026-12-24'), 'This week');
  assert.equal(label('2026-12-27'), 'This week');
  assert.equal(label('2026-12-28'), 'Next week');
  assert.equal(label('2027-01-03'), 'Next week');
  assert.equal(label('2027-01-04'), 'Later');
  assert.equal(label('2026-12-21'), 'Yesterday');
  assert.equal(label('2026-12-20'), 'Earlier');
});

test('on a Sunday the next day is tomorrow, and the days after it next week', () => {
  assert.equal(whenLabel('2026-12-28', '2026-12-27'), 'Tomorrow');
  assert.equal(whenLabel('2026-12-29', '2026-12-27'), 'Next week');
});

test('a day reads as a person writes it, whatever the time zone', () => {
  assert.equal(dayLabel('2026-12-28'), 'Mon 28 Dec');
  assert.equal(dayLabel('2027-01-01', '2026-12-28'), 'Fri 1 Jan 2027'); // another year is spelled out
});

test('events group by day, soonest first, keeping the order within a day', () => {
  const days = byDay([event({ date: '2027-01-12', symbol: 'TCS' }), event({ symbol: 'B' }), event({ symbol: 'A' })], '2026-12-27');
  assert.deepEqual(days.map((d) => [d.date, d.when, d.events.map((e) => e.symbol)]),
    [['2026-12-28', 'Tomorrow', ['B', 'A']], ['2027-01-12', 'Later', ['TCS']]]);
});

test('a watchlist keeps its companies and what touches everyone', () => {
  const rbi = event({ kind: 'rbi_policy', symbol: null });
  const shut = event({ kind: 'holiday', symbol: null, company: 'Christmas' });
  assert.deepEqual(forWatchlist([shut], []), [shut]);
  assert.deepEqual(forWatchlist([shut], [], false), []);
  const unlisted = event({ kind: 'ipo_open', symbol: null, company: 'Newco Limited' });
  const all = [event(), event({ symbol: 'TCS' }), rbi, unlisted];
  assert.deepEqual(forWatchlist(all, ['tcs']).map((e) => e.symbol), ['TCS', null]);
  assert.deepEqual(forWatchlist(all, ['tcs'], false).map((e) => e.symbol), ['TCS']);
  assert.deepEqual(forWatchlist(all, []), [rbi]);
});

test('the .ics text is one all-day event', () => {
  const ics = icsFor(event(), new Date('2026-12-22T10:00:00Z'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  const lines = ics.split('\r\n');
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261228') && lines.includes('DTEND;VALUE=DATE:20261229'));
  assert.ok(lines.includes('SUMMARY:GAIL: dividend (ex-date)'));
  assert.ok(lines.includes('UID:dividend-GAIL-20261228@stocksense'));
  assert.ok(lines.includes('DTSTAMP:20261222T100000Z') && lines.includes('STATUS:CONFIRMED'));
});

test('.ics escapes text, folds long lines and marks an expected date as tentative', () => {
  const ics = icsFor(event({ detail: `Shares; split, ${'₹'.repeat(60)}\nnext`, confirmed: false, date: '2026-12-31' }));
  const bytes = new TextEncoder();
  for (const line of ics.split('\r\n')) assert.ok(bytes.encode(line).length <= 75, line);
  const text = ics.replaceAll('\r\n ', '');
  assert.ok(text.includes('Shares\\; split\\, ₹₹') && text.includes('₹\\nnext'));
  assert.ok(text.includes('STATUS:TENTATIVE') && text.includes('Expected date'));
  assert.ok(text.includes('DTEND;VALUE=DATE:20270101'));
});

test('an event without a symbol is named by its company', () => {
  const ics = icsFor(event({ kind: 'ipo_open', symbol: null, company: 'Newco (India) Limited' }));
  assert.ok(ics.includes('SUMMARY:Newco (India) Limited: IPO opens'));
  assert.ok(ics.includes('UID:ipo_open-newco-india-limited-20261228@stocksense'));
  assert.equal(icsFileName(event({ kind: 'ipo_open', symbol: null, company: 'Newco (India) Limited' })), 'newco-india-limited-ipo_open-2026-12-28.ics');
});

test('the next holiday is found within ten days, today included', () => {
  const xmas = event({ kind: 'holiday', symbol: null, company: 'Christmas', date: '2026-12-25' });
  assert.equal(nextHoliday([event({ date: '2026-12-24' }), xmas], '2026-12-23'), xmas);
  assert.equal(nextHoliday([xmas], '2026-12-25'), xmas);
  assert.equal(nextHoliday([xmas], '2026-12-14'), null);
  assert.equal(nextHoliday([xmas], '2026-12-26'), null);
});
