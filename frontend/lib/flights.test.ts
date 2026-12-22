// node --test lib/flights.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sharing } from './flights.ts';

/** A pretend server: each call waits until it is answered by hand. */
function server() {
  const calls: { path: string; signal: AbortSignal; answer: (v: unknown) => void }[] = [];
  const get = sharing((path, signal) => new Promise(answer => { calls.push({ path, signal, answer }); }));
  return { calls, get };
}

test('two callers at the same moment share one request, and a later one asks again', async () => {
  const { calls, get } = server();
  const a = get('/market/indices'), b = get('/market/indices', new AbortController().signal), other = get('/sectors');
  assert.deepEqual(calls.map(c => c.path), ['/market/indices', '/sectors']);
  calls[0].answer([1]); calls[1].answer(null);
  assert.deepEqual(await a, [1]);
  assert.deepEqual(await b, [1]);
  assert.equal(await other, null);
  get('/market/indices');
  assert.equal(calls.length, 3);
});

test('one caller leaving gets null and does not take the answer from the other', async () => {
  const { calls, get } = server();
  const gone = new AbortController();
  const a = get('/x', gone.signal), b = get('/x', new AbortController().signal);
  gone.abort();
  assert.equal(await a, null);
  assert.equal(calls[0].signal.aborted, false);
  calls[0].answer('here');
  assert.equal(await b, 'here');
});

test('the request is cancelled once everyone has left, and the next caller starts afresh', async () => {
  const { calls, get } = server();
  const one = new AbortController(), two = new AbortController();
  get('/x', one.signal); get('/x', two.signal);
  one.abort(); two.abort();
  assert.equal(calls[0].signal.aborted, true);
  const again = get('/x', new AbortController().signal);
  assert.equal(calls.length, 2);
  calls[1].answer(7);
  assert.equal(await again, 7);
});

test('a caller who has already left never asks', async () => {
  const { calls, get } = server();
  assert.equal(await get('/x', AbortSignal.abort()), null);
  assert.equal(calls.length, 0);
});
