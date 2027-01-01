// node --test lib/pricesAsOf.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { asShown, dated, lateNotice, lateStatus, onDay, readLate, sameDay } from './pricesAsOf.ts';

const LATE = readLate('2026-11-23; shares=2026-12-24')!;

test('no header means current prices, and anything unreadable means none', () => {
  assert.equal(readLate(null), null);
  assert.deepEqual(LATE, { day: '2026-11-23', shares: '2026-12-24' });
  assert.deepEqual(readLate('2026-11-23'), { day: '2026-11-23', shares: '2026-11-23' });
  for (const odd of ['none', '', 'soon', '23-11-2026']) assert.deepEqual(readLate(odd), { day: null, shares: null }, odd);
});

test('answers from different days are told apart, and current prices never differ from each other', () => {
  assert.ok(sameDay(null, null) && sameDay(LATE, readLate('2026-11-23; shares=2026-12-24')));
  for (const other of [null, readLate('none'), readLate('2026-11-24; shares=2026-12-24'), readLate('2026-11-23; shares=2026-12-25')]) assert.ok(!sameDay(LATE, other) && !sameDay(other, LATE));
});

test('words stay as they are when prices are current', () => {
  assert.equal(onDay(null), ' today');
  assert.equal(dated(null, 'on the day', d => `on ${d}`, ''), 'on the day');
  assert.equal(onDay(LATE), ' on 23 Nov');
  assert.equal(onDay(readLate('none')), '');
  const rule = 'its score falls below 55 (now 83)';
  assert.equal(asShown(null, rule), rule);
  assert.equal(asShown(LATE, rule), 'its score falls below 55 (83 here)');
});

test('old prices are never called open, live or today’s', () => {
  const waiting = { day: null, shares: null, waiting: true };
  for (const late of [LATE, readLate('none')!, waiting]) {
    const s = lateStatus(late);
    assert.equal(s.open, false);
    assert.doesNotMatch(`${s.label} ${s.prices} ${s.title}`, /\b(open|live|today)\b/i);
  }
  assert.equal(lateStatus(LATE).prices, 'Close 23 Nov');
  assert.match(lateNotice(LATE), /closing prices of 23 November 2026/);
  assert.match(lateNotice(readLate('none')!), /aren’t shown right now/);
  assert.match(lateNotice(waiting), /at least 30 days old/);
});

// A page the server draws is kept for hours, longer if nobody opens it, so turning on delayed prices can't reach it: it must hold no
// price at any time. A new file that asks the API on the server fails here until somebody has checked it and added it.
test('what the server draws and keeps holds nothing that comes from a price', () => {
  const app = new URL('../app/', import.meta.url);
  const files = readdirSync(app, { recursive: true, encoding: 'utf8' }).map(f => f.replaceAll('\\', '/')).filter(f => /\.tsx?$/.test(f));
  const asks = files.map(f => ({ f, text: readFileSync(new URL(f.split('/').map(encodeURIComponent).join('/'), app), 'utf8') })).filter(x => /lib\/server'|\bfetch\(|lib\/api'/.test(x.text.replace(/import type .*/g, '')));
  assert.deepEqual(asks.map(x => x.f).sort(), [
    'course/[lesson]/opengraph-image.tsx', 'etfs/[symbol]/opengraph-image.tsx', 'etfs/[symbol]/page.tsx', 'etfs/sitemap.ts', 'funds/[fund]/opengraph-image.tsx', 'funds/[fund]/page.tsx', 'funds/sitemap.ts',
    'layout.tsx', // only the API's address, for the browser to ask with (lib/ahead.ts): it draws no answer
    'learn/[metric]/opengraph-image.tsx', 'learn/[metric]/page.tsx',
    'stocks/[symbol]/opengraph-image.tsx', 'stocks/[symbol]/page.tsx', 'stocks/sitemap.ts',
    'sw.js/route.ts', // only the API's address, for the one answer the worker keeps (lib/offline.ts)
    'themes/[theme]/opengraph-image.tsx', 'themes/[theme]/page.tsx', 'themes/sitemap.ts',
  ]);
  for (const { f, text } of asks) {
    assert.doesNotMatch(text, /\.(price|change\w*|pe|pb|market_cap|score|dividend_yield|yield\w*|reaction\w*|history)\b(?!\.breakdown)/, f);
    if (/\b(peers|members)\b/.test(text)) assert.match(text, /byName\(|members\.length/, `${f}: companies in the API's order, the largest first`);
  }
});
