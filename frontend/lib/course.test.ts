// node --test lib/course.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AFTER, AFTER_LESSONS, cameFromLesson, chargesExplained, compound, courseOf, COURSES, emptyProgress, finished, fromLessonQuery, GROUPS, LESSONS, lessonById,
  lessonFromParams, nextLesson, numberOf, parseProgress, passed, percentDone, record, rupees, score, sipValue,
  goOn, splitLead, START, tryOf, started, totalMinutes, TRY_LABEL, visit,
} from './course.ts';
import { LIMITS } from './checkup.ts';
import { CHARGES } from './paper.ts';
import { outcomes } from './regular.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';
import { pct } from './rulesWords.ts';

const ALL = COURSES.flatMap(c => c.lessons);

const lesson = LESSONS[0];
const right = (i: number) => lesson.quiz[i].options.findIndex(o => o.correct);
const wrong = (i: number) => lesson.quiz[i].options.findIndex(o => !o.correct);

test('nine lessons and then eight, each with unique ids, body, takeaway and a page to try', () => {
  assert.equal(LESSONS.length, 9);
  assert.equal(AFTER_LESSONS.length, 8);
  assert.equal(new Set(ALL.map(l => l.id)).size, ALL.length);
  for (const l of ALL) {
    assert.ok(l.body.length >= 3 && l.body.length <= 6, `${l.id}: ${l.body.length} paragraphs`);
    assert.ok(l.takeaway.length > 0, l.id);
    assert.ok(l.tryIt.label && l.tryIt.page, l.id);
  }
});

test('every lesson has 3 questions, each with exactly one correct answer and an explanation', () => {
  for (const l of ALL) {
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
  assert.ok(lines.includes(`STT): ${pct(CHARGES.stt)} `));
  assert.ok(lines.includes(`Stamp duty: ${pct(CHARGES.stamp)} `));
  assert.ok(lines.includes(`GST: ${pct(CHARGES.gst)} `));
  assert.ok(lines.includes(`₹${CHARGES.dp.toFixed(2)}`));
  assert.doesNotMatch(lines, /e-\d|0000000/, 'no float noise in the rates');
});

test('every lesson is in exactly one group, in course order', () => {
  assert.deepEqual(GROUPS.flatMap(g => g.ids), LESSONS.map(l => l.id));
  assert.deepEqual(AFTER.groups.flatMap(g => g.ids), AFTER_LESSONS.map(l => l.id));
  assert.equal(totalMinutes, 40);
  assert.equal(AFTER.minutes, 38);
  assert.equal(numberOf(lessonById('buying')!), 4);
  assert.equal(numberOf(lessonById('selling')!), 3, 'numbered within its own course');
  assert.equal(courseOf(lessonById('selling')!), AFTER);
  assert.equal(courseOf(lessonById('taxes')!), START);
});

test('every page a lesson sends people to has a button label', () => {
  for (const l of ALL) for (const t of [l.tryIt, tryOf(l)]) assert.ok(TRY_LABEL[t.page], `${l.id}: ${t.page}`);
});

test('a query names a lesson only when there is one', () => {
  assert.equal(lessonFromParams(new URLSearchParams('?lesson=buying'))?.id, 'buying');
  assert.equal(lessonFromParams(new URLSearchParams('?lesson=ghost')), null);
  assert.equal(lessonFromParams(new URLSearchParams()), null);
  assert.equal(lessonFromParams(null), null);
});

test('only a page opened from a lesson offers the way back', () => {
  assert.equal(cameFromLesson(new URLSearchParams(fromLessonQuery('sips')))?.id, 'sips');
  assert.equal(cameFromLesson(new URLSearchParams('?lesson=sips')), null);
  assert.equal(cameFromLesson(new URLSearchParams('?from=course&lesson=ghost')), null);
});

test('splitLead sets a paragraph’s opening term apart and never loses text', () => {
  assert.deepEqual(splitLead('Net margin: profit kept.'), ['Net margin:', ' profit kept.']);
  assert.deepEqual(splitLead('Prices rise. That is inflation: slow.'), ['', 'Prices rise. That is inflation: slow.']);
  for (const l of ALL) for (const b of l.body) assert.equal(splitLead(b).join(''), b);
});

test('started: false only for a browser that has done nothing', () => {
  assert.ok(!started(emptyProgress()));
  assert.ok(started(visit(emptyProgress(), 'demat')));
  assert.ok(started(record(emptyProgress(), 'demat', 0)));
});

test('the second course keeps its own progress, and the first is complete at its own nine lessons', () => {
  let first = emptyProgress();
  for (const l of LESSONS) first = record(first, l.id, 3);
  assert.ok(finished(first));
  assert.equal(first.done.length, LESSONS.length);
  assert.equal(record(first, 'selling', 3), first, 'a lesson of the other course changes nothing');
  assert.equal(visit(first, 'selling'), first);

  let second = visit(emptyProgress(), 'results', AFTER);
  assert.equal(nextLesson(second, AFTER)?.id, 'results');
  second = record(second, 'results', 2, AFTER);
  assert.equal(nextLesson(second, AFTER)?.id, 'checking');
  assert.equal(percentDone(second, AFTER), 13);
  assert.deepEqual(parseProgress(JSON.stringify(second), AFTER), second);
  assert.deepEqual(parseProgress(JSON.stringify(second)), emptyProgress(), 'read as the first course, it counts for nothing');
  for (const l of AFTER_LESSONS) second = record(second, l.id, 3, AFTER);
  assert.ok(finished(second, AFTER));
  assert.equal(nextLesson(second, AFTER), null);
});

test('the second course’s lessons have addresses, and “Try it” can open a tab', () => {
  assert.equal(lessonFromParams(new URLSearchParams('?lesson=ipos'))?.id, 'ipos');
  const q = new URLSearchParams(fromLessonQuery('results', lessonById('results')!.tryIt.query));
  assert.equal(cameFromLesson(q)?.id, 'results');
  assert.equal(q.get('tab'), 'financials');
});

test('the worked numbers in the second course add up', () => {
  const text = (id: string) => lessonById(id)!.body.join(' ');
  const has = (id: string, ...parts: string[]) => { for (const p of parts) assert.ok(text(id).includes(p), `${id}: ${p}`); };

  has('choosing-fund', rupees(compound(100_000, 10.7, 20)), rupees(compound(100_000, 9.5, 20)), rupees(0.01 * 50_000));
  assert.equal(Math.round((compound(100_000, 10.7, 20) - compound(100_000, 9.5, 20)) / 10_000), 15, 'about ₹1.5 lakh apart');

  const shares = 70_000 * 1.3, fd = 30_000 * 1.06, whole = shares + fd;
  has('checking', rupees(shares), rupees(fd), rupees(whole), `${Math.round(100 * shares / whole)}%`, rupees(shares - 0.7 * whole));
  has('checking', `more than ${100 * LIMITS.mix.ok} percentage points`);

  has('selling', `${100 * (1 / 0.8 - 1)}%`, rupees(rulesOn(TEXT_DAY).short * 40_000));
  assert.equal(rupees(compound(10_000, 2, 52)), '₹28,003');
  has('tips', 'about ₹28,000', rupees(1_000 * 25), rupees(1_000 * 8));
  has('results', `₹${25 - 14} crore`, `${100 * 10.8 / 120}%`);
  has('small-companies', rupees(10_000 / 2));
  has('ipos', rupees(150 * 100));
  assert.equal(200_000 / 50_000, 4, 'one in four');
});

test('nothing to try after a lesson needs a sale, or asks for more trades', () => {
  for (const l of ALL) assert.doesNotMatch(tryOf(l).label, /^(sell|buy)\b|another|more trades/i, l.id);
  assert.match(tryOf(lessonById('taxes')!).label, /don’t have to sell/);
});

test('no lesson tells anyone what to buy', () => {
  for (const l of ALL) assert.doesNotMatch(JSON.stringify(l), /top pick|must[- ]buy|we recommend|sure to rise/i, l.id);
});

test('the regular and direct lesson’s sum is the one the fund page works out', () => {
  const o = outcomes({ monthly: 5000, years: 20, rate: 0.11, gap: 1 }), text = lessonById('regular-direct')!.body.join(' ');
  for (const v of [o.direct, o.regular, o.put]) assert.ok(text.includes(`₹${Math.round(v).toLocaleString('en-IN')}`), String(v));
  assert.equal((o.less / 100_000).toFixed(1), '4.6');
});

test('after a practice order: the lesson left open, then the next, and nothing once all are done', () => {
  assert.deepEqual(goOn(emptyProgress()), { label: 'Start the course', href: '/course' });
  const open = visit(emptyProgress(), 'buying');
  assert.deepEqual(goOn(open), { label: 'Back to lesson 4', href: '/course/buying' });
  assert.deepEqual(goOn(record(open, 'buying', 3)), { label: 'Next lesson', href: '/course/reading' });
  assert.equal(goOn({ ...open, done: LESSONS.map(l => l.id) }), null);
});

test('the new look never sends people to a page by its classic name', () => {
  for (const l of ALL) assert.doesNotMatch(tryOf(l).label, /Paper Trading|paper portfolio|Screener|horizon/, l.id);
});
