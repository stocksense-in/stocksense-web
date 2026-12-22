// node --test lib/lessonNames.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lessonById } from './course.ts';
import { LESSON_NAMES } from './lessonNames.ts';

test('the names other pages show are the lessons’ own', () => {
  for (const [id, named] of Object.entries(LESSON_NAMES)) {
    const lesson = lessonById(id);
    assert.deepEqual(named, { title: lesson?.title, minutes: lesson?.minutes }, id);
  }
});
