// node --test lib/journey.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { doneCount, next, steps } from './journey.ts';

const blank = { lessonsDone: 0, lessonsTotal: 9, goals: 0, profile: false, paperTrades: 0, watched: 0 };

test('a new visitor starts with the course', () => {
  const s = steps(blank);
  assert.equal(next(s)?.id, 'learn');
  assert.equal(next(s)?.action, 'Start the course');
  assert.equal(doneCount(s), 0);
});

test('steps can be done in any order; the next is the first not done', () => {
  const s = steps({ ...blank, lessonsDone: 4, profile: true, paperTrades: 2 });
  assert.equal(next(s)?.id, 'learn');
  assert.equal(next(s)?.action, 'Continue the course');
  assert.equal(next(steps({ ...blank, lessonsDone: 9, profile: true }))?.id, 'goals');
  assert.equal(steps({ ...blank, paperTrades: 1 })[3].progress, '1 trade');
});

test('everything done leaves no next step', () => {
  const s = steps({ lessonsDone: 9, lessonsTotal: 9, goals: 2, profile: true, paperTrades: 5, watched: 3 });
  assert.equal(next(s), null);
  assert.equal(doneCount(s), 5);
});

test('a course with no lessons is never counted as finished', () => {
  assert.equal(steps({ ...blank, lessonsTotal: 0 })[0].done, false);
});
