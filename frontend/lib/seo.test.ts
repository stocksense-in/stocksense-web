// node --test lib/seo.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { indexed, LEGAL_LINKS, legalApproved, pageMeta, ROUTES, siteUrl, sitemapEntries } from './seo.ts';

test('every app route has an SEO entry, and every entry a route', () => {
  const dirs = readdirSync(new URL('../app', import.meta.url))
    .filter(d => existsSync(new URL(`../app/${d}/page.tsx`, import.meta.url))) // not the icons or the worker's file
    .map(d => `/${d}`);
  const paths = ROUTES.map(r => r.path).filter(p => p !== '/');
  assert.deepEqual([...paths].sort(), [...dirs].sort());
});

test('titles and descriptions fit search results', () => {
  for (const r of ROUTES) {
    assert.ok(r.title.length <= 70, `${r.path} title is ${r.title.length} characters`);
    assert.ok(r.description.length >= 50 && r.description.length <= 220, `${r.path} description is ${r.description.length}`);
  }
  assert.equal(new Set(ROUTES.map(r => r.title)).size, ROUTES.length);
});

test('page metadata: absolute home title, canonical paths, login kept out of the index', () => {
  assert.deepEqual(pageMeta('/').title, { absolute: ROUTES[0].title });
  assert.equal(pageMeta('/goals').alternates.canonical, '/goals');
  assert.deepEqual(pageMeta('/login').robots, { index: false, follow: true });
  assert.equal('robots' in pageMeta('/course'), false);
  assert.throws(() => pageMeta('/nope'));
});

test('site address and sitemap', () => {
  assert.equal(siteUrl(undefined), 'http://localhost:3000');
  assert.equal(siteUrl('https://stocksense.in/'), 'https://stocksense.in');
  assert.equal(siteUrl('stocksense.in'), 'http://localhost:3000');
  const urls = sitemapEntries('https://x.in', new Date(0)).map(e => e.url);
  assert.equal(urls[0], 'https://x.in');
  assert.ok(urls.includes('https://x.in/course'));
  assert.ok(!urls.some(u => u.endsWith('/login') || u.endsWith('/ui-gallery')));
});

test('the legal pages stay out of search results until they are approved, with that one word', () => {
  for (const v of [undefined, '', 'on', 'true', 'Approved']) assert.equal(legalApproved(v), false, String(v));
  assert.equal(legalApproved('approved'), true);
  const legal = ROUTES.filter(r => r.legal);
  assert.deepEqual(legal.map(r => r.path), LEGAL_LINKS.map(l => l.path));
  const urls = (approved: boolean) => sitemapEntries('https://x.in', new Date(0), approved).map(e => e.url);
  for (const r of legal) {
    assert.equal(indexed(r, false), false);
    assert.equal(indexed(r, true), true);
    assert.ok(!urls(false).includes(`https://x.in${r.path}`));
    assert.ok(urls(true).includes(`https://x.in${r.path}`));
    assert.deepEqual(pageMeta(r.path).robots, { index: false, follow: true });
  }
});

test('every page has a share picture', () => {
  for (const r of ROUTES) {
    const m = pageMeta(r.path);
    assert.equal(m.openGraph.images[0].url, '/opengraph-image');
    assert.equal(m.twitter.card, 'summary_large_image');
  }
});
