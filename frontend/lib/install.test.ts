// node --test lib/install.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catchScript, INSTALL_EVENT, installWay, isIos } from './install.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const way = (ua: string, more = {}) => installWay({ caught: false, installed: false, ua, touchPoints: 5, ...more });

test('who is offered the home screen, and how', () => {
  assert.equal(way(ANDROID, { caught: true }), 'ask');
  assert.equal(way(ANDROID), null); // no dialog to show, so nothing is promised
  assert.equal(way(IPHONE), 'ios');
  assert.equal(way(`${IPHONE} Instagram 300.0`), null);
  for (const ua of [ANDROID, IPHONE]) assert.equal(way(ua, { installed: true, caught: true }), null);
  assert.equal(isIos(MAC, 5), true); // an iPad
  assert.equal(isIos(MAC, 0), false);
});

test('the browser’s own offer is held back, not shown on arrival', () => {
  let handler: (e: { preventDefault: () => void }) => void = () => {};
  const window: Record<string, unknown> = {}, told: string[] = [];
  let held = false;
  new Function('addEventListener', 'window', 'dispatchEvent', 'Event', catchScript)(
    (n: string, h: typeof handler) => { assert.equal(n, 'beforeinstallprompt'); handler = h; }, window, (e: { type: string }) => told.push(e.type), Event);
  handler({ preventDefault: () => { held = true; } });
  assert.ok(held && window.__install);
  assert.deepEqual(told, [INSTALL_EVENT]);
});
