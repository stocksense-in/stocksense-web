// node --test lib/ahead.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aheadScript } from './ahead.ts';

/** Runs the script against stand-ins for the page, and lists what it asks for. */
function asks(pathname: string, search = '', ui = 'next'): string[] {
  const links: { href: string; rel: string; as: string; crossOrigin: string }[] = [];
  const document = { documentElement: { getAttribute: () => ui }, createElement: () => ({}), head: { appendChild: (l: (typeof links)[number]) => links.push(l) } };
  new Function('document', 'location', aheadScript('https://api.x.in'))(document, { pathname, search });
  for (const l of links) assert.deepEqual([l.rel, l.as, l.crossOrigin], ['preload', 'fetch', 'anonymous']);
  return links.map(l => l.href.replace('https://api.x.in', ''));
}

test('a page’s first answers are asked for before its scripts have run', () => {
  assert.deepEqual(asks('/dashboard'), ['/market/indices', '/market/overview']);
  assert.deepEqual(asks('/stocks/INFY', '?tab=news'), ['/stocks/INFY', '/stocks/INFY/history?range=1y']);
  assert.deepEqual(asks('/funds/122639-parag-parikh-flexi-cap'), ['/mf/funds/122639']);
  assert.deepEqual(asks('/funds/122639'), ['/mf/funds/122639']);
  assert.deepEqual(asks('/etfs'), ['/etfs']);
  assert.deepEqual(asks('/etfs/NIFTYBEES'), ['/etfs/NIFTYBEES']);
  assert.deepEqual(asks('/themes'), ['/themes']);
  assert.deepEqual(asks('/themes/data-centres'), ['/themes/data-centres']);
});

test('the symbol is written as lib/api.ts writes it', () => {
  assert.equal(asks('/stocks/m%26m')[0], '/stocks/M%26M');
  assert.equal(asks('/stocks/BAJAJ-AUTO')[0], '/stocks/BAJAJ-AUTO');
});

test('nothing is asked for that the page may not want', () => {
  assert.deepEqual(asks('/screener'), ['/stocks?sort=market_cap&page=1&page_size=25', '/sectors']);
  assert.deepEqual(asks('/screener', '?sector=IT'), []);
  assert.deepEqual(asks('/dashboard', '', 'classic'), []);
  assert.deepEqual(asks('/funds'), []);
  assert.deepEqual(asks('/course/buying'), []);
  assert.deepEqual(asks('/stocks/INFY/more'), []);
});
