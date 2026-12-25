// node --test lib/seo.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { indexed, jsonForHtml, LEGAL_LINKS, legalApproved, ownMeta, pageMeta,  ROUTES, siteUrl, sitemapEntries, trail } from './seo.ts';

test('every app route has an SEO entry, and every entry a route', () => {
  const dirs = readdirSync(new URL('../app', import.meta.url))
    .filter(d => statSync(new URL(`../app/${d}`, import.meta.url)).isDirectory())
    .map(d => `/${d}`).filter(p => p !== '/stocks'); // only its companies have pages, and /stocks itself leads to the list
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

test('a page of its own: its picture is left to the file beside it, and a long title goes without the site’s name', () => {
  const m = ownMeta({ path: '/stocks/INFY', title: 'Infosys (INFY) share: profit, debt and owners explained', description: 'd' });
  assert.equal(m.title, 'Infosys (INFY) share: profit, debt and owners explained');
  assert.equal(m.alternates.canonical, '/stocks/INFY');
  assert.equal('images' in m.openGraph || 'robots' in m, false);
  assert.deepEqual(ownMeta({ path: '/x', title: 'x'.repeat(56), description: 'd' }).title, { absolute: 'x'.repeat(56) });
  assert.deepEqual(ownMeta({ path: '/x', title: 'x', description: 'd', index: false }).robots, { index: false, follow: true });
});

test('a name can’t get out of the structured data it is in', () => {
  const data = trail([{ name: 'Stocks', path: '/screener' }, { name: '</script><script>alert(1)</script> & Co', path: '/stocks/X' }], 'https://x.in');
  const html = jsonForHtml(data);
  assert.doesNotMatch(html, /[<>&]/);
  assert.deepEqual(JSON.parse(html), data);
  assert.deepEqual(data.itemListElement[1], { '@type': 'ListItem', position: 2, name: '</script><script>alert(1)</script> & Co', item: 'https://x.in/stocks/X' });
});
