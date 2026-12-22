// node --test lib/course.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cameFromLesson, chargesExplained, compound, emptyProgress, finished, fromLessonQuery, GROUPS, LESSONS, lessonById,
  lessonFromParams, lessonQuery, nextLesson, numberOf, parseProgress, passed, percentDone, record, rupees, score, sipValue,
  splitLead, started, totalMinutes, TRY_LABEL, visit,
} from './course.ts';
import { CHARGES } from './paper.ts';

const lesson = LESSONS[0];
const right = (i: number) => lesson.quiz[i].options.findIndex(o => o.correct);
const wrong = (i: number) => lesson.quiz[i].options.findIndex(o => !o.correct);

test('nine lessons, each with unique ids, body, takeaway and a page to try', () => {
  assert.equal(LESSONS.length, 9);
  assert.equal(new Set(LESSONS.map(l => l.id)).size, LESSONS.length);
  for (const l of LESSONS) {
    assert.ok(l.body.length >= 3 && l.body.length <= 6, `${l.id}: ${l.body.length} paragraphs`);
    assert.ok(l.takeaway.length > 0, l.id);
    assert.ok(l.tryIt.label && l.tryIt.page, l.id);
  }
});

test('every lesson has 3 questions, each with exactly one correct answer and an explanation', () => {
  for (const l of LESSONS) {
    assert.equal(l.quiz.length, 3, l.id);
    for (const q of l.quiz) {
      assert.equal(q.options.filter(o => o.correct).length, 1, `${l.id}: ${q.q}`);
      assert.ok(q.options.length >= 2, q.q);
      assert.equal(new Set(q.options.map(o => o.text)).size, q.options.length, `duplicate option: ${q.q}`);
      assert.ok(q.why.length > 0, q.q);
    }
  }
});

test('quiz scoring counts correct answers; unanswered and out-of-range count as wrong', () => {
  assert.equal(score(lesson, [right(0), right(1), right(2)]), 3);
  assert.equal(score(lesson, [right(0), wrong(1), right(2)]), 2);
  assert.equal(score(lesson, [null, null, right(2)]), 1);
  assert.equal(score(lesson, [9, -1]), 0);
  assert.equal(score(lesson, []), 0);
  assert.ok(passed(2) && passed(3));
  assert.ok(!passed(1) && !passed(0));
});

test('recording a result keeps the best score and completes the lesson at 2 of 3', () => {
  let p = record(emptyProgress(), 'options', 1);
  assert.deepEqual(p.done, []);
  assert.equal(p.best.options, 1);
  assert.equal(p.last, 'options');
  p = record(p, 'options', 2);
  assert.deepEqual(p.done, ['options']);
  p = record(p, 'options', 0);
  assert.equal(p.best.options, 2, 'a worse retry keeps the best score');
  assert.deepEqual(p.done, ['options'], 'and the lesson stays complete');
  p = record(p, 'why-invest', 3);
  assert.deepEqual(p.done, ['why-invest', 'options'], 'kept in course order');
  assert.equal(record(p, 'no-such-lesson', 3), p);
});

test('progress parses what was saved and drops anything malformed', () => {
  assert.deepEqual(parseProgress(null), emptyProgress());
  assert.deepEqual(parseProgress('not json'), emptyProgress());
  assert.deepEqual(parseProgress('[]'), emptyProgress());
  assert.deepEqual(parseProgress(JSON.stringify({ version: 2, done: ['why-invest'] })), emptyProgress());

  const saved = record(record(emptyProgress(), 'demat', 3), 'why-invest', 2);
  assert.deepEqual(parseProgress(JSON.stringify(saved)), saved);

  const messy = parseProgress(JSON.stringify({
    version: 1,
    done: ['taxes', 'ghost', 7, 'why-invest', 'taxes'],
    best: { taxes: 3, ghost: 3, 'why-invest': 9, options: 1.5, demat: -1, buying: 2 },
    last: 'ghost',
  }));
  assert.deepEqual(messy, { version: 1, done: ['why-invest', 'taxes'], best: { taxes: 3, buying: 2 }, last: null });
});

test('next lesson: the open one if unfinished, then the next unfinished, then null', () => {
  let p = emptyProgress();
  assert.equal(nextLesson(p)?.id, 'why-invest');
  p = visit(p, 'reading');
  assert.equal(nextLesson(p)?.id, 'reading', 'continue where you left off');
  p = record(p, 'reading', 3);
  assert.equal(nextLesson(p)?.id, 'sizing', 'the lesson after the one just finished');
  for (const l of LESSONS.slice(4)) p = record(p, l.id, 2);
  assert.equal(nextLesson(p)?.id, 'why-invest', 'wraps round to earlier lessons left undone');
  for (const l of LESSONS) p = record(p, l.id, 3);
  assert.equal(nextLesson(p), null);
  assert.ok(finished(p));
  assert.equal(percentDone(p), 100);
  assert.equal(visit(p, 'ghost'), p);
});

test('the worked numbers quoted in the lessons match the arithmetic', () => {
  const text = (id: string) => lessonById(id)!.body.join(' ');
  const why = text('why-invest');
  assert.ok(why.includes(rupees(compound(100_000, 10, 20))), rupees(compound(100_000, 10, 20)));
  assert.ok(why.includes(rupees(compound(100_000, 3, 20))));
  assert.ok(why.includes(rupees(compound(100_000, 6, 20))));
  const sips = text('sips');
  assert.ok(sips.includes(rupees(5_000 * 12 * 15)));
  assert.ok(sips.includes(rupees(sipValue(5_000, 12, 15))), rupees(sipValue(5_000, 12, 15)));
  assert.ok(sips.includes(rupees(sipValue(5_000, 10, 15))));
});

test('lesson 4 quotes the simulator’s own charge rates', () => {
  const lines = chargesExplained(CHARGES).join('\n');
  assert.match(lines, /STT\): 0\.1% /);
  assert.match(lines, /Stamp duty: 0\.015% /);
  assert.match(lines, /GST: 18% /);
  assert.ok(lines.includes(`₹${CHARGES.dp.toFixed(2)}`));
  assert.doesNotMatch(lines, /e-\d|0000000/, 'no float noise in the rates');
});

test('every lesson is in exactly one group, in course order', () => {
  assert.deepEqual(GROUPS.flatMap(g => g.ids), LESSONS.map(l => l.id));
  assert.equal(totalMinutes, 40);
  assert.equal(numberOf(lessonById('buying')!), 4);
});

test('every page a lesson sends people to has a button label', () => {
  for (const l of LESSONS) assert.ok(TRY_LABEL[l.tryIt.page], `${l.id}: ${l.tryIt.page}`);
});

test('a lesson has an address; an unknown one is the list', () => {
  assert.equal(lessonFromParams(new URLSearchParams(lessonQuery('buying')))?.id, 'buying');
  assert.equal(lessonFromParams(new URLSearchParams('?lesson=ghost')), null);
  assert.equal(lessonFromParams(new URLSearchParams()), null);
  assert.equal(lessonFromParams(null), null);
});

test('only a page opened from a lesson offers the way back', () => {
  assert.equal(cameFromLesson(new URLSearchParams(fromLessonQuery('sips')))?.id, 'sips');
  assert.equal(cameFromLesson(new URLSearchParams(lessonQuery('sips'))), null);
  assert.equal(cameFromLesson(new URLSearchParams('?from=course&lesson=ghost')), null);
});

test('splitLead sets a paragraph’s opening term apart and never loses text', () => {
  assert.deepEqual(splitLead('Net margin: profit kept.'), ['Net margin:', ' profit kept.']);
  assert.deepEqual(splitLead('Prices rise. That is inflation: slow.'), ['', 'Prices rise. That is inflation: slow.']);
  for (const l of LESSONS) for (const b of l.body) assert.equal(splitLead(b).join(''), b);
});

test('started: false only for a browser that has done nothing', () => {
  assert.ok(!started(emptyProgress()));
  assert.ok(started(visit(emptyProgress(), 'demat')));
  assert.ok(started(record(emptyProgress(), 'demat', 0)));
});
