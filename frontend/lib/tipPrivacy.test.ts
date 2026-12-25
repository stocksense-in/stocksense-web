// A pasted message must never leave the browser. Two proofs, as far as a test can go: the files that hold the text have no way to send or keep it,
// and reading every sample touches nothing outside. What the page does in a real browser was looked at by hand: docs/ui/pages/tip-check.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, findShares } from './findShare.ts';
import * as samples from './fixtures/tipSamples.ts';
import { fromMessage, promised, signs, tipHref } from './tipCheck.ts';
import { plain, readMessage } from './tipMessage.ts';

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
const PAGE = 'components/next/pages/TipPage.tsx', PASTE = 'components/next/pages/tip/Paste.tsx', NAMES = 'components/next/pages/tip/useShareNames.ts', ANSWERS = 'components/next/pages/tip/Answers.tsx', FORM = 'components/next/pages/tip/TipForm.tsx';
const WAYS_OUT = /\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bimport\(|localStorage|sessionStorage|indexedDB|\bcookie\b|\bcaches\b|postMessage|BroadcastChannel|\bconsole\b|new Image\b|\bWorker\b|dangerouslySetInnerHTML|\beval\b|\btrack\w*\(|\blog\w*\(/;

test('the files that see the message have no way to send, keep or log it', () => {
  for (const f of ['lib/tipMessage.ts', 'lib/findShare.ts', 'lib/tipCheck.ts', PASTE, ANSWERS, PAGE, NAMES, FORM]) assert.doesNotMatch(source(f), WAYS_OUT, f);
  for (const f of ['lib/tipMessage.ts', 'lib/findShare.ts', 'lib/tipCheck.ts']) {
    assert.doesNotMatch(source(f), /^import (?!type )/m, `${f} runs nothing from elsewhere`);
    assert.doesNotMatch(source(f), /\b(?:window|document|navigator|location|history|globalThis|process)\b\s*[.[]/, f);
  }
});

test('the page hands the text only to the rules and to the box it is typed in', () => {
  const lines = source(PAGE).split('\n').filter(l => /\bmessage\b|\btext\b/.test(l.replace(/"[^"]*"|'[^']*'|\b(?:the|pasted) message\b/g, ''))).map(l => l.trim());
  const known = [/^import /, /^const \[message, setMessage\] = useState\(''\);$/, /^const text = useDeferredValue\(message\);/, /^if \(!text\.trim\(\)\) return null;$/, /^const p = plain\(text\), shares = /, /^\}, \[text, names\]\);$/, /^const paste = \(text: string\) => \{ setMessage\(text\); setEdits\(/, /^<Paste message=\{message\} status=\{heard\} onMessage=\{paste\} onNeed=\{loadNames\} \/>$/];
  for (const l of lines) assert.ok(known.some(k => k.test(l)), `a new use of the message: ${l}`);
  // The one request made because of a message takes nothing from it, and the address is built from a symbol alone.
  assert.match(source(NAMES), /api\.shareNames\(\)/);
  assert.equal(source(NAMES).match(/\bapi\.\w+/g)!.length, 1);
  assert.doesNotMatch(source(PASTE), /\bapi\b|href|<form|\bname="/);
  assert.equal(source(PAGE).match(/pushState|replaceState/g)!.length, 1);
  assert.match(source(PAGE), /pushState\(null, '', tipHref\(s \?\? undefined\)\)/);
  assert.equal(tipHref('M&M').includes('M%26M'), true);
});

test('spell checkers and translators that work on somebody’s server are kept off the text', () => {
  for (const a of ['spellCheck={false}', 'autoComplete="off"', 'translate="no"', 'data-gramm="false"']) assert.ok(source(PASTE).includes(a), a);
  assert.match(source(ANSWERS), /className="tp-quotes" translate="no"/);
});

test('reading a message touches no network, storage, address or log', () => {
  const names = JSON.parse(readFileSync(new URL('./fixtures/names.json', import.meta.url), 'utf8'));
  const touched: string[] = [], g = globalThis as Record<string, unknown>, before = new Map<string, PropertyDescriptor | undefined>();
  const traps = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'document', 'window', 'location', 'history', 'console', 'Image', 'Worker', 'BroadcastChannel', 'process'];
  const out: unknown[] = [];
  try {
    for (const t of traps) { before.set(t, Object.getOwnPropertyDescriptor(g, t)); Object.defineProperty(g, t, { configurable: true, get() { touched.push(t); return undefined; } }); }
    void g.fetch; // the trap itself works
    const index = buildIndex({ names, was: {}, sme: [] });
    for (const set of Object.values(samples)) for (const s of set) {
      const p = plain(s.text), shares = findShares(p, index), r = readMessage(p, shares.sure.length > 0), tip = fromMessage(r, null);
      out.push(signs(tip), promised(tip));
    }
  } finally {
    for (const [t, d] of before) if (d) Object.defineProperty(g, t, d); else delete g[t];
  }
  assert.ok(out.length > 200);
  assert.deepEqual(touched, ['fetch']);
});

test('the page says so', () => {
  assert.match(source(PASTE), /We never send, save or log it/);
});
