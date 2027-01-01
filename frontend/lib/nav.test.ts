// node --test lib/nav.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DESTINATIONS, NAV_BLURBS, pageHref, PATHS, placeOf, SITE_PAGES } from './nav.ts';
import { ROUTES } from './seo.ts';
import type { Page } from './types';

const PAGES = Object.keys(PATHS) as Page[];

test('every page has an address the site serves', () => {
  const served = new Set(ROUTES.map(r => r.path));
  for (const p of Object.values(PATHS)) assert.ok(served.has(p), `${p} is not a route`);
  assert.equal(pageHref('analysis', '?s=INFY'), '/analysis?s=INFY');
});

test('every page has exactly one place, so nothing is unreachable or listed twice', () => {
  const placed = DESTINATIONS.flatMap(d => d.tabs.flatMap(t => [...t.pages.map(p => p.page), ...(t.also ?? [])]));
  const footer = SITE_PAGES.map(p => p.page);
  assert.deepEqual([...placed, ...footer].sort(), [...PAGES].sort());
  for (const p of PAGES) assert.equal(placeOf(p) === null, footer.includes(p), p);
});

test('a destination opens a page of its own', () => {
  assert.equal(DESTINATIONS.length, 5);
  for (const d of DESTINATIONS) assert.equal(placeOf(d.opens)?.destination.id, d.id);
});

test('placeOf finds the tab and the pages that share it', () => {
  const rhp = placeOf('rhp');
  assert.equal(rhp?.destination.label, 'Explore');
  assert.equal(rhp?.tab.label, 'IPOs');
  assert.deepEqual(rhp?.siblings.map(s => s.page), ['ipo', 'rhp']);
  assert.equal(placeOf('analysis')?.tab.label, 'Stocks');
  assert.deepEqual(placeOf('analysis')?.siblings, []); // a company page is not one of the two ways to find one
  assert.deepEqual(placeOf('funds')?.siblings.map(s => s.page), ['funds', 'etf']);
  assert.deepEqual([placeOf('crash')?.tab.label, placeOf('spot')?.tab.label], ['Exercises', 'Exercises']);
  assert.equal(placeOf(undefined), null);
});

test('labels are short enough for a phone and blurbs for two lines', () => {
  for (const d of DESTINATIONS) {
    assert.ok(d.label.length <= 9, d.label);
    for (const t of d.tabs) assert.ok(t.label.length <= 10, t.label);
  }
  for (const [p, b] of Object.entries(NAV_BLURBS)) assert.ok(b.length <= 60, `${p}: ${b.length}`);
});
