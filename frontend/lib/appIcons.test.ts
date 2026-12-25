// node --test lib/appIcons.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { BRASS, ICONS, INK, markSvg, SHORTCUTS } from './appIcons.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the icon is the mark in the header, in the light theme’s colours', () => {
  const header = read('components/next/shell/Header.tsx'), css = read('app/next.css');
  for (const part of ['x="6" y="17" width="18" height="5" rx="1.5"', 'd="M18.5 8v14"']) assert.ok(header.includes(part) && markSvg(false).includes(part), part);
  assert.ok(css.includes(`--nx-ink: ${INK};`) && css.includes(`--nx-brass-fill: ${BRASS};`));
});

test('there is one of each size Android asks for, and one it may cut to its own shape', () => {
  assert.deepEqual(ICONS.filter(i => !i.full).map(i => i.size), [192, 512]);
  assert.equal(ICONS.filter(i => i.full).length, 1);
  // All of the mark lies in the circle that is never cut away: 40% of the width around the middle.
  const far = Math.max(...[[6, 17], [6, 22], [24, 22], [20, 6.5]].map(([x, y]) => Math.hypot(1.5 + x * 0.9 - 15, 1.5 + y * 0.9 - 15)));
  assert.ok(far < 12, String(far));
  assert.ok(SHORTCUTS.length <= 4);
});
