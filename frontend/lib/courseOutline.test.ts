// node --test lib/courseOutline.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COURSES } from './course.ts';
import { OUTLINES } from './courseOutline.ts';

test('the outline is the courses without their texts', () => {
  const names = COURSES.map(c => ({
    id: c.id, title: c.title, minutes: c.minutes,
    lessons: c.lessons.map(({ id, title, minutes, words }) => ({ id, title, minutes, ...(words ? { words } : {}) })),
  }));
  assert.deepEqual(OUTLINES, names);
});
