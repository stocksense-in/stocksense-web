// node --test lib/recall.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COURSES } from './course.ts';
import { addDays, answered, backOn, dayOf, due, emptyRecall, GAPS, isPutOff, parseRecall, pick, putOff, putOffDays, REST, ROUND, sync, type Recall } from './recall.ts';
import { RECALL } from './recallQuestions.ts';

const DAY = '2026-12-25';
const IDS = COURSES.flatMap(c => c.lessons).map(l => l.id);
const start = (done: string[], today = DAY) => sync(emptyRecall(), done, today);
const on = (n: number, from = DAY) => addDays(from, n);

test('a lesson comes back after two days, then a week, three weeks and two months, and then no more', () => {
  let r = start(['buying']), today = DAY;
  const waited: number[] = [];
  for (let days = 1; days <= 400; days++) {
    today = on(days);
    if (!due(r, ['buying'], today).length) continue;
    waited.push(days);
    r = answered(r, 'buying', `q${waited.length}`, true, today);
  }
  assert.deepEqual(waited, [2, 9, 30, 90]);
  assert.deepEqual(waited.map((d, i) => d - (waited[i - 1] ?? 0)), GAPS);
  assert.equal(backOn(r.lessons.buying), null);
});

test('one missed comes back in two days with the same question, before the others, and starts over', () => {
  const ids = ['a1', 'a2', 'a3'];
  let r = start(['a', 'b']);
  r = answered(r, 'a', 'a1', true, on(2));
  r = answered(r, 'a', 'a2', false, on(9));
  assert.equal(backOn(r.lessons.a), on(11));
  assert.equal(pick(r.lessons.a, ids), 'a2');
  assert.deepEqual(due(r, ['b', 'a'], on(11)), ['a', 'b']);
  r = answered(r, 'a', 'a2', true, on(11));
  assert.equal(r.lessons.a.missed, undefined);
  assert.equal(backOn(r.lessons.a), on(18));
});

test('a new question each time, until all are used: then the one asked longest ago', () => {
  const ids = ['a1', 'a2', 'a3'];
  let r = start(['a']);
  const seen: string[] = [];
  for (let i = 0, day = DAY; i < 4; i++) {
    day = backOn(r.lessons.a)!;
    const q = pick(r.lessons.a, ids)!;
    seen.push(q);
    r = answered(r, 'a', q, true, day);
  }
  assert.deepEqual(seen, ['a1', 'a2', 'a3', 'a1']);
  // A question that was taken out of the site is never picked.
  assert.equal(pick({ on: DAY, step: 0, asked: ['gone', 'a1'], missed: 'gone' }, ids), 'a2');
  assert.equal(pick({ on: DAY, step: 0, asked: ['gone', ...ids] }, ids), 'a1');
  assert.equal(pick(undefined, ids), 'a1');
  assert.equal(pick(undefined, []), undefined);
});

test('many due at once: five in a day, a day off between, and none is forgotten', () => {
  let r = start(IDS);
  assert.deepEqual(due(r, IDS, DAY), [], 'nothing on the day itself, even for lessons finished long ago');
  assert.deepEqual(due(r, IDS, on(300)), IDS.slice(0, ROUND));
  const asked = new Set<string>();
  const days: number[] = [];
  for (let d = 300; asked.size < IDS.length; d++) {
    const list = due(r, IDS, on(d));
    assert.ok(list.length <= ROUND);
    if (list.length) days.push(d);
    for (const id of list) { asked.add(id); r = answered(r, id, 'q', true, on(d)); }
    assert.deepEqual(due(r, IDS, on(d)), [], 'a finished round is not followed by another the same day');
    assert.ok(d < 320);
  }
  for (let i = 1; i < days.length; i++) assert.ok(days[i] - days[i - 1] >= REST, String(days));
});

test('a round left halfway goes on the same day, and doesn’t grow', () => {
  let r = start(IDS);
  const first = due(r, IDS, on(5));
  r = answered(r, first[0], 'q', true, on(5));
  r = answered(r, first[1], 'q', false, on(5));
  assert.deepEqual(due(r, IDS, on(5)), first.slice(2));
  assert.deepEqual(due(r, IDS, on(6)), []);
  assert.equal(due(r, IDS, on(7)).length, ROUND);
});

test('“Not now” holds for a week, then longer, and a round ends it', () => {
  let r = start(['a']);
  assert.equal(isPutOff(r, on(2)), false);
  r = putOff(r, on(2));
  assert.equal(isPutOff(r, on(2)), true);
  assert.equal(isPutOff(r, on(8)), true);
  assert.equal(isPutOff(r, on(9)), false);
  r = putOff(r, on(9));
  assert.deepEqual([isPutOff(r, on(29)), isPutOff(r, on(30))], [true, false]);
  assert.deepEqual([1, 2, 3, 4, 50].map(putOffDays), [7, 21, 60, 60, 60]);
  assert.equal(answered(r, 'a', 'q', true, on(30)).later, null);
});

test('a day is the Indian one, whatever the device’s time zone', () => {
  assert.equal(dayOf(new Date('2026-12-25T18:29:59Z')), '2026-12-25');
  assert.equal(dayOf(new Date('2026-12-25T18:30:00Z')), '2026-12-26');
  // The same moment, as a phone in Delhi, New York and Auckland would write it.
  for (const at of ['2026-12-26T01:00:00+05:30', '2026-12-25T14:30:00-05:00', '2026-12-26T08:30:00+13:00']) assert.equal(dayOf(new Date(at)), '2026-12-26', at);
  const zone = process.env.TZ;
  try {
    for (const tz of ['America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      assert.equal(dayOf(new Date('2027-03-14T10:00:00Z')), '2027-03-14', tz);
      assert.equal(addDays('2027-03-13', 2), '2027-03-15', `${tz}: across a change of the clocks`);
    }
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
  assert.equal(addDays('2027-12-31', 60), '2028-02-29');
});

test('a clock moved backwards doesn’t lose a lesson for years', () => {
  // Finished, answered and put off while the device thought it was 2031.
  let r = answered(start(['a', 'b'], '2031-01-01'), 'a', 'q', true, '2031-01-03');
  r = putOff(r, '2031-01-03');
  const back = sync(r, ['a', 'b'], DAY);
  assert.deepEqual(back.lessons.a, { ...r.lessons.a, on: DAY });
  assert.equal(back.round, null);
  assert.deepEqual(back.later, { on: DAY, times: 1 });
  assert.deepEqual(due(back, ['a', 'b'], on(2)), ['b']);
  assert.deepEqual(due(back, ['a', 'b'], on(7)), ['b', 'a']);
  assert.equal(isPutOff(back, on(7)), false);
  assert.equal(sync(back, ['a', 'b'], DAY), back);
  // Set back to 1970 and then put right: no pile, and what was remembered stays so.
  const old = sync(sync(r, ['a', 'b'], '1970-01-01'), ['a', 'b'], DAY);
  assert.equal(old.lessons.a.step, 1);
  assert.ok(due(old, ['a', 'b'], DAY).length <= ROUND);
});

test('a lesson removed from the course, or cleared, is forgotten; one finished again starts again', () => {
  let r = answered(start(['a', 'gone']), 'a', 'q', true, on(2));
  assert.deepEqual(due(r, ['a'], on(2)), [], 'not asked about even before it is cleared away');
  r = sync(r, ['a'], on(3));
  assert.deepEqual(Object.keys(r.lessons), ['a']);
  assert.equal(r.lessons.a.step, 1);
  r = sync(r, [], on(4));
  assert.deepEqual(r.lessons, {});
  r = sync(r, ['a'], on(5));
  assert.deepEqual(r.lessons.a, { on: on(5), step: 0, asked: [] });
  assert.equal(answered(r, 'gone', 'q', true, on(5)), r);
});

test('nothing changes when nothing has to', () => {
  const r = start(['a', 'b']);
  assert.equal(sync(r, ['a', 'b'], on(3)), r);
  assert.equal(sync(r, ['b', 'a'], on(3)), r);
  const empty = emptyRecall();
  assert.equal(sync(empty, [], DAY), empty);
});

test('what is saved is read back, and anything malformed is dropped', () => {
  const r: Recall = putOff(answered(start(['buying', 'sips']), 'buying', 'buy-1', false, on(2)), on(2));
  assert.deepEqual(parseRecall(JSON.stringify(r)), r);
  for (const bad of [null, '', 'x', '[]', 'null', '{}', '{"version":2,"lessons":{}}', '{"version":1}', '{"version":1,"lessons":[1]}']) assert.deepEqual(parseRecall(bad), emptyRecall(), String(bad));
  const messy = parseRecall(JSON.stringify({
    version: 1, round: { on: '2026-13-01', n: 1 }, later: { on: DAY, times: 0 },
    lessons: { a: { on: '2026-02-30', step: 1 }, b: { on: DAY, step: -1 }, c: { on: DAY, step: 99, asked: ['x', 3], missed: 4 }, d: 7 },
  }));
  assert.deepEqual(messy, { version: 1, round: null, later: null, lessons: { c: { on: DAY, step: GAPS.length, asked: ['x'] } } });
});

test('every lesson of the course can be asked about', () => {
  const r = start(IDS);
  for (const id of IDS) assert.ok(pick(r.lessons[id], RECALL[id].map(q => q.id)), id);
});
