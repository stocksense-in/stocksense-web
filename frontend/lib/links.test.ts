// node --test lib/links.test.ts
// The other links are tested beside the pages they lead to: checklist, compare and themes.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rupees } from './inr.ts';
import { tipHref } from './links.ts';
import * as tipCheck from './tipCheck.ts';

test('the tip check’s own copies say the same', () => {
  for (const s of [undefined, 'INFY', 'm&m', 'BAJAJ-AUTO']) assert.equal(tipHref(s), tipCheck.tipHref(s));
  for (const v of [0, 7, 10_657, 99_949, 99_950, 742_000, 9_949_999, 9_950_000, 1.305e10, -2.5e7]) assert.equal(rupees(v), tipCheck.rupees(v), String(v));
});
