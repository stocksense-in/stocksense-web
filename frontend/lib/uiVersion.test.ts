// node --test lib/uiVersion.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bootScript, defaultUi, parseTheme, parseUi, resolveTheme, THEME_KEY, UI_KEY } from './uiVersion.ts';

test('the new interface is the default, and NEXT_PUBLIC_UI can bring classic back for everyone', () => {
  assert.equal(defaultUi(undefined), 'next');
  assert.equal(defaultUi('classic'), 'classic');
  assert.equal(defaultUi('Classic!'), 'next');
});

test('saved values are read strictly', () => {
  assert.equal(parseUi('classic'), 'classic');
  assert.equal(parseUi('v3'), null);
  assert.equal(parseTheme(null), 'light');
  assert.equal(parseTheme('dark'), 'dark');
  assert.equal(parseTheme('neon'), 'light');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
});

/** Runs the head script against stand-ins for the page and the browser's storage. */
function boot(saved: Record<string, string> | 'blocked', systemDark = false, fallback: 'next' | 'classic' = 'next') {
  const attrs: Record<string, string> = {};
  const documentElement = { setAttribute: (k: string, v: string) => { attrs[k] = v; } };
  const localStorage = { getItem: (k: string) => { if (saved === 'blocked') throw new Error('blocked'); return saved[k] ?? null; } };
  new Function('document', 'localStorage', 'matchMedia', bootScript(fallback))({ documentElement }, localStorage, () => ({ matches: systemDark }));
  return attrs;
}

test('the head script puts the saved choice on <html> before the first paint', () => {
  assert.deepEqual(boot({}), { 'data-ui': 'next', 'data-theme': 'light' });
  assert.deepEqual(boot({ [UI_KEY]: 'classic', [THEME_KEY]: 'dark' }), { 'data-ui': 'classic', 'data-theme': 'dark' });
  assert.deepEqual(boot({ [THEME_KEY]: 'system' }, true), { 'data-ui': 'next', 'data-theme': 'dark' });
  assert.deepEqual(boot({ [UI_KEY]: 'nonsense' }, false, 'classic'), { 'data-ui': 'classic', 'data-theme': 'light' });
  assert.deepEqual(boot('blocked'), { 'data-ui': 'next', 'data-theme': 'light' });
});
