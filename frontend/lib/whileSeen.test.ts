// node --test lib/whileSeen.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { whileSeen } from './whileSeen.ts';

test('figures are asked for on time while the page is seen, and once on coming back', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const page = Object.assign(new EventTarget(), { hidden: false }) as unknown as Document & { hidden: boolean };
  const turn = (hidden: boolean) => { (page as { hidden: boolean }).hidden = hidden; page.dispatchEvent(new Event('visibilitychange')); };
  let ran = 0;
  const stop = whileSeen(() => { ran++; }, 1000, page);
  t.mock.timers.tick(2000);
  assert.equal(ran, 2);
  turn(true);
  t.mock.timers.tick(60_000);
  assert.equal(ran, 2);
  turn(false);
  assert.equal(ran, 3);
  turn(true); turn(false); // away for less than a turn: nothing was missed
  assert.equal(ran, 3);
  t.mock.timers.tick(1000);
  assert.equal(ran, 4);
  stop();
  t.mock.timers.tick(5000);
  assert.equal(ran, 4);
});
