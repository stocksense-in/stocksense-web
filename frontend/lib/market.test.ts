// node --test lib/market.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addHolidays, addSessions, closeDay, holiday, inSession, ist, marketStatus, parseTime } from './market.ts';

test('timestamps without a zone are UTC; ones with a zone keep it', () => {
  assert.equal(parseTime('2026-12-11T04:37:12')?.toISOString(), '2026-12-11T04:37:12.000Z');
  assert.equal(parseTime('2026-12-12T00:42:06+05:30')?.toISOString(), '2026-12-11T19:12:06.000Z');
  assert.equal(parseTime('2026-12-11T18:22:01Z')?.toISOString(), '2026-12-11T18:22:01.000Z');
  assert.equal(parseTime('2026-12-11')?.toISOString(), '2026-12-11T00:00:00.000Z');
  assert.equal(parseTime(null), null);
  assert.equal(parseTime('not a date'), null);
});

test('India time from UTC', () => {
  assert.deepEqual(ist(new Date('2026-12-11T20:00:00Z')), { weekday: 6, minutes: 90, date: '2026-12-12' });
});

test('the session runs 09:15 to 15:30 IST on weekdays', () => {
  assert.ok(!inSession(new Date('2026-12-11T03:44:00Z'))); // Fri 09:14 IST
  assert.ok(inSession(new Date('2026-12-11T03:45:00Z'))); // Fri 09:15
  assert.ok(inSession(new Date('2026-12-11T09:59:00Z'))); // Fri 15:29
  assert.ok(!inSession(new Date('2026-12-11T10:00:00Z'))); // Fri 15:30
  assert.ok(!inSession(new Date('2026-12-12T05:00:00Z'))); // Saturday
});

test('a quote read at night, before the open or at a weekend is the last weekday’s close', () => {
  const day = (iso: string) => { const d = closeDay(new Date(iso)); return d && ist(d).date; };
  assert.equal(day('2026-12-21T20:24:04Z'), '2026-12-21'); // Tuesday 01:54 IST: Monday's close
  assert.equal(day('2026-12-21T10:00:00Z'), '2026-12-21'); // 15:30 IST
  assert.equal(day('2026-12-20T10:24:54Z'), '2026-12-18'); // Sunday: Friday's close
  assert.equal(day('2026-12-21T03:00:00Z'), '2026-12-18'); // Monday 08:30 IST: Friday's close
  assert.equal(day('2026-12-21T04:37:00Z'), null); // Monday 10:07 IST: trading
  assert.equal(marketStatus(new Date('2026-12-22T04:00:00Z'), '2026-12-21T20:24:04').prices, 'Close 21 Dec');
});

test('the badge separates closing prices from prices taken during the day', () => {
  const sat = new Date('2026-12-12T05:00:00Z');
  const close = marketStatus(sat, '2026-12-11T10:00:00');
  assert.equal(close.label, 'Market closed');
  assert.equal(close.prices, 'Close 11 Dec');
  assert.match(close.title, /closing prices of 11 Dec/);

  const during = marketStatus(new Date('2026-12-11T05:00:00Z'), '2026-12-11T04:37:12');
  assert.ok(during.open);
  assert.equal(during.prices, 'Prices 11 Dec, 10:07');
  assert.doesNotMatch(during.title, /earlier day/);

  const old = marketStatus(new Date('2026-12-14T05:00:00Z'), '2026-12-11T04:37:12');
  assert.match(old.title, /on an earlier day/);
  assert.equal(marketStatus(sat, null).prices, '');
});

test('a holiday has no session, and its prices are the close before it', () => {
  const christmas = new Date('2026-12-25T05:30:00Z'); // Friday 11:00 IST
  assert.equal(holiday(christmas), 'Christmas');
  assert.ok(!inSession(christmas));
  const s = marketStatus(christmas, '2026-12-25T05:00:00');
  assert.equal(s.label, 'Market holiday');
  assert.equal(s.prices, 'Close 24 Dec');
  assert.match(s.title, /shut today: Christmas/);
  // Monday before the open: past the weekend and the holiday, to Thursday
  assert.equal(marketStatus(new Date('2026-12-28T03:00:00Z'), '2026-12-28T02:00:00').prices, 'Close 24 Dec');
  assert.equal(holiday(new Date('2027-08-15T05:30:00Z')), null); // a Sunday
});

test('holidays that move each year come from the calendar', () => {
  const holi = new Date('2027-03-22T05:30:00Z'); // a Monday
  assert.ok(inSession(holi));
  addHolidays([{ date: '2027-03-22', name: 'Holi' }]);
  assert.ok(!inSession(holi));
  assert.equal(holiday(holi), 'Holi');
});

test('a Sunday or a holiday with a session has a close of its own', () => {
  const monday = new Date('2026-11-09T03:00:00Z'); // before the open, after the Muhurat hour on Sunday 8 November
  const day = () => { const d = closeDay(monday); return d && ist(d).date; };
  assert.equal(day(), '2026-11-06');
  addSessions(['2026-11-08']);
  assert.equal(day(), '2026-11-08');
});

test('Laxmi Pujan is shut in the day, with an hour in the evening', () => {
  addHolidays([{ date: '2027-10-29', name: 'Diwali Laxmi Pujan' }]);
  const s = marketStatus(new Date('2027-10-29T05:30:00Z'), null);
  assert.equal(s.label, 'Market holiday');
  assert.match(s.title, /about an hour in the evening/);
});
