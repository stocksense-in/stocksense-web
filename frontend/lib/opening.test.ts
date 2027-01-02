// node --test lib/opening.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { STORED } from './legal.ts';
import { openingScript, SAVED } from './opening.ts';

/** Runs the script against stand-ins for the page: whether it says that the page opens differently. */
function back(pathname: string, { search = '', hash = '', saved = {} as Record<string, string>, blocked = false } = {}): boolean {
  let said = false;
  const document = { documentElement: { setAttribute: (name: string) => { assert.equal(name, 'data-back'); said = true; } } };
  const localStorage = { getItem: (k: string) => { if (blocked) throw new Error('blocked'); return saved[k] ?? null; } };
  new Function('document', 'location', 'localStorage', openingScript())(document, { pathname, search, hash }, localStorage);
  return said;
}

test('a first visit reads the page’s own HTML', () => {
  for (const page of Object.keys(SAVED)) assert.equal(back(page), false, page);
  assert.equal(back('/goals', { saved: { 'stocksense.theme': 'dark', 'stocksense.paper': '{}' } }), false);
});

test('somebody with something saved there doesn’t see the page of a first visit', () => {
  for (const [page, keys] of Object.entries(SAVED)) for (const k of keys) assert.equal(back(page, { saved: { [k]: '{}' } }), true, `${page} ${k}`);
});

test('nor does a link that asks for something', () => {
  assert.equal(back('/funds', { search: '?kind=equity' }), true);
  assert.equal(back('/tip-check', { hash: '#shared' }), true);
  assert.equal(back('/about', { search: '?a=1', saved: { 'stocksense.goals': '{}' } }), false);
});

test('with storage blocked nothing is saved, and the page still opens', () => assert.equal(back('/goals', { blocked: true }), false));

test('every name is one that the site saves under', () => {
  for (const k of Object.values(SAVED).flat()) assert.ok(STORED.some(x => x.key === k), k);
});
