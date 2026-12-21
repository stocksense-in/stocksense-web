// node --test lib/nav.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { NAV_BLURBS, navGroups, pageHref, PATHS, TAB_PAGES, type NavEntry } from './nav.ts';
import { ROUTES } from './seo.ts';

test('every page has an address the site serves', () => {
  const served = new Set(ROUTES.map(r => r.path));
  for (const p of Object.values(PATHS)) assert.ok(served.has(p), `${p} is not a route`);
  assert.equal(pageHref('analysis', '?s=INFY'), '/analysis?s=INFY');
});

test('every page in the classic sidebar is in the new menus or on the home link', () => {
  const src = readFileSync(new URL('./constants.ts', import.meta.url), 'utf8');
  const items = [...src.matchAll(/\{ id: '(\w+)', icon: '[^']+', label: '([^']+)', section: '(\w+)'/g)]
    .map(m => ({ id: m[1], label: m[2], section: m[3] }) as NavEntry);
  assert.ok(items.length >= 15);
  const groups = navGroups(items, ['Core', 'Plan', 'Intelligence', 'Learning']);
  const shown = groups.flatMap(g => g.items.map(i => i.id));
  assert.deepEqual([...shown, 'dashboard'].sort(), items.map(i => i.id).sort());
  assert.deepEqual(groups.map(g => g.label), ['Markets', 'Plan', 'Research', 'Learn']);
});

test('menu lines stay short enough for one or two lines', () => {
  for (const [p, b] of Object.entries(NAV_BLURBS)) assert.ok(b.length <= 60, `${p}: ${b.length}`);
  assert.equal(new Set(TAB_PAGES.map(t => t.page)).size, 4);
});
