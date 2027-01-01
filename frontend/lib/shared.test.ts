// node --test lib/shared.test.ts
// What happens to a shared message in the worker itself is in lib/offline.test.ts, and with a real browser in scripts/journeys.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NOT_SHARED, SHARE_TARGET, SHARED, sharedText } from './shared.ts';
import { mayOffer, MOST_COUNTED, tipsBefore } from './tipCount.ts';

const file = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (p: string) => file(p).replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

test('what apps hand over becomes one message, without saying anything twice', () => {
  assert.equal(sharedText({ title: null, text: ' Buy INFY ', url: null }), 'Buy INFY');
  assert.equal(sharedText({ title: 'A video', text: '', url: 'https://x.test/1' }), 'A video\nhttps://x.test/1');
  assert.equal(sharedText({ title: 'Buy INFY', text: 'Buy INFY now https://x.test/1', url: 'https://x.test/1' }), 'Buy INFY now https://x.test/1');
  for (const nothing of [null, undefined, {}, { text: 3 }, { text: {} }, { text: '  ' }]) assert.equal(sharedText(nothing), '');
});

test('a message is posted, never put in an address, and offered only where the worker can take it', () => {
  assert.equal(SHARE_TARGET.method, 'POST');
  assert.equal(SHARE_TARGET.enctype, 'multipart/form-data');
  for (const to of [SHARED, NOT_SHARED]) assert.match(to, /^\/tip-check#[a-z-]+$/);
  assert.match(code('app/manifest.ts'), /\.\.\.\(offlineOn\(\) && \{ share_target: SHARE_TARGET \}\)/);
});

test('without the worker our server answers without opening what it was sent', () => {
  const route = code('app/tip-check/shared/route.ts');
  // It isn't even given the request, so it has nothing to read, pass on or log.
  assert.match(route, /export function POST\(\) \{/);
  assert.doesNotMatch(route, /request|\breq\b|formData|\.text\(|\.json\(|console|log|fetch|headers\(\)|cookies/i);
  assert.match(route, /status: 303/); // the browser then asks with a get, and leaves the message behind
  // proxy.ts runs before a route, and Next.js keeps a copy of what it is sent for that, so it must not be asked about this address.
  const matcher = /matcher: \[([\s\S]*?)\n {2}\]/.exec(file('proxy.ts'))![1];
  assert.doesNotMatch(matcher, /tip-check|'\/:path|\(\.\*\)/);
});

test('the home screen is offered with the second to the fourth tip, and not after that', () => {
  assert.deepEqual([null, '0', '1', '3', '4', '9', 'x', '12'].map(tipsBefore), [0, 0, 1, 3, 4, 0, 0, 0]);
  assert.deepEqual([0, 1, 2, 3, 4].map(mayOffer), [false, true, true, true, false]);
  assert.equal(tipsBefore(String(MOST_COUNTED)), MOST_COUNTED);
});
