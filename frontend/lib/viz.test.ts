// node --test lib/viz.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bandOf, extent, linePath, nearestIndex, niceTicks, position, spread } from './viz.ts';

test('extent skips gaps', () => {
  assert.deepEqual(extent([null, 3, undefined, -1, NaN]), [-1, 3]);
  assert.equal(extent([null]), null);
});

test('ticks are round, cover the data and survive a flat line', () => {
  assert.deepEqual(niceTicks(985, 1690, 4), [800, 1000, 1200, 1400, 1600, 1800]);
  assert.deepEqual(niceTicks(0, 1, 4), [0, 0.25, 0.5, 0.75, 1]);
  const flat = niceTicks(100, 100);
  assert.ok(flat[0] <= 100 && flat[flat.length - 1] >= 100 && flat.length > 1);
  assert.ok(niceTicks(-1.5, 1.41).includes(0));
});

test('a missing value breaks the line', () => {
  assert.equal(linePath([1, 2, null, 4, 5], i => i, v => v), 'M0.0,1.0L1.0,2.0M3.0,4.0L4.0,5.0');
});

test('positions stay on the scale', () => {
  assert.equal(nearestIndex(0.52, 101), 52);
  assert.equal(nearestIndex(9, 10), 9);
  assert.deepEqual(spread(250, 3), [0, 125, 249]);
  assert.deepEqual(spread(2, 5), [0, 1]);
  assert.equal(position(150, 0, 100), 100);
  assert.equal(position(5, 5, 5), 50);
  assert.deepEqual([bandOf(1, 2, 3), bandOf(2, 2, 3), bandOf(4, 2, 3)], ['below', 'within', 'above']);
});
