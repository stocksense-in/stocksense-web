// node --test lib/lessonNames.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COURSES, lessonById } from './course.ts';
import { LESSON_IDS, LESSON_NAMES } from './lessonNames.ts';

test('the names other pages show are the lessons’ own', () => {
  for (const [id, named] of Object.entries(LESSON_NAMES)) {
    const lesson = lessonById(id);
    assert.deepEqual(named, { title: lesson?.title, minutes: lesson?.minutes }, id);
  }
});

test('every lesson is on the list of addresses', () => {
  assert.deepEqual([...LESSON_IDS].sort(), COURSES.flatMap(c => c.lessons).map(l => l.id).sort());
});
