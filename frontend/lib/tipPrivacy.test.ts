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
const PAGE = 'components/next/pages/TipPage.tsx', PASTE = 'components/next/pages/tip/Paste.tsx', NAMES = 'components/next/pages/tip/useShareNames.ts', ANSWERS = 'components/next/pages/tip/Answers.tsx', FORM = 'components/next/pages/tip/TipForm.tsx', SHARED = 'components/next/pages/tip/useShared.ts', REPLY = 'components/next/pages/tip/Reply.tsx', WHICH = 'components/next/pages/tip/WhichShare.tsx', CHECKED = 'components/next/pages/tip/Checked.tsx';
const LATER = "import('./tip/rules')";
const RULES = ['lib/tipStart.ts', 'lib/tipMessage.ts', 'lib/findShare.ts', 'lib/tipCheck.ts', 'lib/tipReply.ts', 'lib/shared.ts'];
const WAYS_OUT = /\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bimport\(|localStorage|sessionStorage|indexedDB|\bcookie\b|\bcaches\b|postMessage|BroadcastChannel|\bconsole\b|new Image\b|\bWorker\b|dangerouslySetInnerHTML|\beval\b|\btrack\w*\(|\blog\w*\(/;

test('the files that see the message have no way to send, keep or log it', () => {
  for (const f of [...RULES, PASTE, WHICH, CHECKED, ANSWERS, NAMES, FORM, SHARED, REPLY]) assert.doesNotMatch(source(f), WAYS_OUT, f);
  // The page loads one file of ours later, by a fixed name. Any other import( in it could carry the text in its address.
  assert.equal(source(PAGE).split(LATER).length, 2);
  assert.doesNotMatch(source(PAGE).replace(LATER, ''), WAYS_OUT, PAGE);
  for (const f of RULES) {
    // lib/tipStart.ts is one of these files, and holds the questions and the limit on length.
    assert.doesNotMatch(source(f).replace(/^(?:import|export) .* from '\.\/tipStart\.ts';$/gm, ''), /^(?:import (?!type )|export .* from )/m, `${f} runs nothing from elsewhere`);
    assert.doesNotMatch(source(f), /\b(?:window|document|navigator|location|history|globalThis|process)\b\s*[.[]/, f);
  }
});

test('the page hands the text only to the rules and to the box it is typed in', () => {
  const lines = source(PAGE).split('\n').filter(l => /\bmessage\b|\btext\b/.test(l.replace(/"[^"]*"|'[^']*'|\b(?:the|pasted) message\b/g, ''))).map(l => l.trim());
  const known = [/^import /, /^const \[message, setMessage\] = useState\(''\);$/, /^const text = useDeferredValue\(message\);/, /^const begun = !!message\.trim\(\) \|\| !!symbol \|\| Object\.keys\(edits\)\.length > 0;$/, /^if \(!rules \|\| !text\.trim\(\)\) return null;$/, /^const p = rules\.plain\(text\), shares = /, /^\}, \[rules, text, index\]\);$/, /^const paste = \(text: string\) => \{ setMessage\(text\); setEdits\(/, /^const wrong = useShared\(text => \{ need\(\); paste\(text\); \}\);$/, /^const before = useTipsBefore\(!!read && message !== EXAMPLE && said\.length > 0\);$/, /^<Paste message=\{message\} status=\{heard\} wrong=\{wrong\} onMessage=\{paste\} onNeed=\{need\} \/>$/];
  for (const l of lines) assert.ok(known.some(k => k.test(l)), `a new use of the message: ${l}`);
  // The one request made because of a message takes nothing from it, and the address is built from a symbol alone.
  assert.match(source(NAMES), /api\.shareNames\(\)/);
  assert.equal(source(NAMES).match(/\bapi\.\w+/g)!.length, 1);
  assert.doesNotMatch(source(PASTE), /\bapi\b|href|<form|\bname="/);
  assert.equal(source(PAGE).match(/pushState|replaceState/g)!.length, 1);
  assert.match(source(PAGE), /pushState\(null, '', tipHref\(s \?\? undefined\)\)/);
  assert.equal(tipHref('M&M').includes('M%26M'), true);
});

test('a shared message comes out of the worker and goes only to the page, and an answer to the group leaves only by a press', () => {
  // The page tells the worker one fixed word. What comes back is handed on and kept nowhere.
  const taken = source('lib/takeShared.ts');
  assert.deepEqual([...taken.matchAll(/postMessage\(([^)]*)\)/g)].map(m => m[1]), ["{ take: 'shared' }, [port2]"]);
  assert.doesNotMatch(taken, /\bfetch\b|localStorage|\bcaches\b|console/);
  assert.deepEqual([...source(SHARED).matchAll(/replaceState\(([^)]*)\)/g)].map(m => m[1]), ["null, '', TIP_PATH"]);
  // What the page loads later is the rules and what they find, and nothing that could send.
  assert.deepEqual([...source('components/next/pages/tip/rules.ts').matchAll(/from '([^']+)'/g)].map(m => m[1]), ['@/lib/findShare', '@/lib/tipCheck', '@/lib/tipMessage', './Answers', './Checked', './WhichShare']);
  // The answer is made from what the page found. The message itself isn't given to it.
  assert.match(source(CHECKED), /<Reply tip=\{tip\} about=\{\{ name: one\?\.name \?\? null, on: day\(todayIST\(\)\), price: old, noFiling: list\.some\(f => f\.id === 'claim' && f\.tone === 'look'\), etf: traded && traded\.reply \}\} \/>/); // traded.reply is made in tip/loadShare.ts from our own figures of the ETF
  assert.match(source(REPLY), /const made = replyFor\(tip, about\);/);
  assert.equal(source(REPLY).match(/navigator\.share\(|writeText\(/g)!.length, 2);
  assert.doesNotMatch(source(REPLY), /href|<form|useEffect/);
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
