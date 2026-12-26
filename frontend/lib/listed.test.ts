// node --test lib/listed.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keeping } from './listed.ts';

function source() {
  const s = { now: 0, asked: 0, down: false };
  const list = keeping(async () => { s.asked++; await null; if (s.down) throw new Error('down'); return s.asked; }, { fresh: 1000, again: 100, clock: () => s.now });
  return { s, list };
}
const nobody = () => {};

test('a crowd causes one question', async () => {
  const { s, list } = source();
  assert.deepEqual(await Promise.all(Array.from({ length: 50 }, () => list.get(nobody))), Array(50).fill(1));
  assert.equal(s.asked, 1);
});

test('an old list is used while a newer one is fetched, and stays when that fails', async () => {
  const { s, list } = source();
  await list.get(nobody);
  s.now = 1000; s.down = true;
  let coming: Promise<void> | undefined;
  assert.equal(await list.get(p => { coming = p; }), 1);
  await coming;
  assert.equal(await list.get(nobody), 1);
  assert.equal(s.asked, 2);
  s.now = 1100; s.down = false;
  await list.get(p => { coming = p; });
  await coming;
  assert.equal(await list.get(nobody), 3);
});

test('without any list the source is left alone for a while after a failure', async () => {
  const { s, list } = source();
  s.down = true;
  for (let i = 0; i < 5; i++) assert.equal(await list.get(nobody), null);
  assert.equal(s.asked, 1);
  s.now = 100; s.down = false;
  assert.equal(await list.get(nobody), 2);
});

test('something that isn’t listed is looked for once more, but not each time', async () => {
  const { s, list } = source();
  await list.get(nobody);
  for (let i = 0; i < 5; i++) assert.equal(await list.newer(), 1);
  s.now = 100;
  for (let i = 0; i < 5; i++) assert.equal(await list.newer(), 2);
});
