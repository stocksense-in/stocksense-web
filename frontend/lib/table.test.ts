// node --test lib/table.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextSort, sortRows } from './table.ts';

test('missing values stay last whichever way it is sorted', () => {
  const rows = [{ v: 2 }, { v: null }, { v: 10 }, { v: 1 }];
  assert.deepEqual(sortRows(rows, r => r.v, 'asc').map(r => r.v), [1, 2, 10, null]);
  assert.deepEqual(sortRows(rows, r => r.v, 'desc').map(r => r.v), [10, 2, 1, null]);
  assert.equal(rows[0].v, 2); // the input is untouched
});

test('words sort by name, and a header flips on the second press', () => {
  assert.deepEqual(sortRows(['b', 'A', 'c'], x => x, 'asc'), ['A', 'b', 'c']);
  assert.deepEqual(nextSort(null, 'price', true), { key: 'price', dir: 'desc' });
  assert.deepEqual(nextSort({ key: 'price', dir: 'desc' }, 'price', true), { key: 'price', dir: 'asc' });
  assert.deepEqual(nextSort({ key: 'price', dir: 'desc' }, 'name', false), { key: 'name', dir: 'asc' });
});
