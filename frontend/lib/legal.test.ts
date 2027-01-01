// node --test lib/legal.test.ts
// The drafts say what the site stores and sends. These tests look in the code for anything they forgot to say.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { gaps, LEGAL_DOCS, notReady, partsOf, PRIVACY, reviewDoc, STORED, type LegalDoc } from './legal.ts';
import { RATES, INFLATION } from './goals.ts';
import { apiOrigin, securityHeaders } from './headers.ts';
import { MAX_MB } from './prospectus.ts';
import { LEGAL_LINKS } from './seo.ts';

const repo = (p: string) => new URL(`../../${p}`, import.meta.url);
const read = (p: string) => readFileSync(repo(p), 'utf8');

/** Every source file the browser could run. */
function sources(dir: string): string[] {
  return readdirSync(repo(dir)).flatMap(f => {
    const p = `${dir}/${f}`;
    return statSync(repo(p)).isDirectory() ? sources(p) : /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}
// The drafts themselves talk about cookies and the like.
const code = ['frontend/app', 'frontend/components', 'frontend/lib'].flatMap(sources).filter(p => !p.endsWith('lib/legal.ts')).map(p => ({ p, text: read(p) }));
const using = (what: RegExp) => code.filter(c => what.test(c.text)).map(c => c.p);

test('each clause is a fact with files that exist, a suggested term, or a gap', () => {
  for (const d of LEGAL_DOCS) for (const s of d.sections) for (const c of s.clauses) {
    const hasGap = partsOf(c.text).some(p => 'who' in p);
    assert.equal(Number(!!c.rests?.length) + Number(!!c.rule) + Number(hasGap), 1, c.text);
    for (const f of c.rests ?? []) assert.ok(existsSync(repo(f)), f);
    assert.doesNotMatch(c.text.replace(/\{(owner|lawyer): [^{}]+\}/g, ''), /[{}]/, c.text);
  }
});

test('the list of what the browser keeps is exactly what the code saves', () => {
  const found = new Set(code.flatMap(c => [...c.text.matchAll(/'(stocksense\.[\w.]+)'/g)].map(m => m[1])));
  assert.deepEqual([...found].sort(), STORED.map(s => s.key).sort());
  for (const s of STORED) assert.ok(read(s.file).includes(`'${s.key}'`), s.key);
  const savers = using(/localStorage\.setItem/);
  for (const p of savers) assert.ok(STORED.some(s => s.file === p) || ['frontend/lib/uiStore.ts', 'frontend/lib/installStore.ts'].includes(p), `${p} saves something the policy doesn't list`);
  assert.deepEqual(using(/sessionStorage|indexedDB|document\.cookie|cookies\(\)/), []);
  // The copy of the lessons kept for use offline, which the policy describes. lib/offline.test.ts tests what goes into it. The last one only takes a shared message from the worker.
  assert.deepEqual(using(/serviceWorker|\bcaches\./).sort(), ['frontend/components/OfflineWorker.tsx', 'frontend/lib/offlineStore.ts', 'frontend/lib/takeShared.ts']);
});

test('the browser talks to no one the policy leaves out', () => {
  // Each new caller has to be read: does it send something the policy doesn't mention?
  assert.deepEqual(using(/\bfetch\(|sendBeacon|XMLHttpRequest|new (WebSocket|EventSource)\(/).sort(), ['frontend/lib/api.ts', 'frontend/lib/server.ts']); // the second runs on the server, and asks our API about a company or fund by its address
  const worker = read('frontend/offline/worker.js'); // asks only for what the page asked, its own pages and files, and CONFIG.data
  assert.deepEqual([...worker.matchAll(/fetch\(([^)]*)\)/g)].map(m => m[1]).sort(), ['event.request', 'name', "path, { cache: 'no-cache' }", 'request', 'request', 'request', 'request', 'url']);
  assert.deepEqual(using(/fonts\.(googleapis|gstatic)\.com/).sort(), ['frontend/components/classic/ClassicFonts.tsx', 'frontend/components/classic/ClassicLogin.tsx', 'frontend/lib/headers.ts']);
  assert.deepEqual(using(/supabase\.from\(/).sort(), ['frontend/components/sections/DashboardPage.tsx', 'frontend/lib/indices.ts']);
  assert.deepEqual(using(/<Script\b|<iframe\b|<script [^>]*src=/), []);
  const policy = securityHeaders([apiOrigin('https://api.x.in')])[0].value;
  const outside = [...policy.matchAll(/https:\/\/([\w.-]+)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(outside)].sort(), ['api.x.in', 'fonts.googleapis.com', 'fonts.gstatic.com']);
  const packages = Object.keys(JSON.parse(read('frontend/package.json')).dependencies).sort();
  assert.deepEqual(packages, ['@supabase/supabase-js', 'next', 'react', 'react-dom'], 'a new package in the browser: does it send anything?');
});

test('no amount or note is a parameter of any request', () => {
  const src = read('frontend/lib/api.ts');
  const calls = src.slice(src.indexOf('export const api = {'), src.indexOf('// ── formatting'));
  assert.doesNotMatch(calls, /amount|capital|qty|quantity|invested|note\b|avg/i);
  assert.equal((src.match(/method: 'POST'/g) ?? []).length, 1); // the prospectus
  assert.match(read('backend/stocksense/api/app.py'), /The file is not stored/);
  assert.equal((read('backend/stocksense/api/app.py').match(/@app\.post\(/g) ?? []).length, 1);
  assert.doesNotMatch(read('backend/stocksense/api/app.py'), /@app\.(put|patch|delete)\(|set_cookie/);
});

test('the numbers in the drafts are the ones in the code', () => {
  const all = JSON.stringify(LEGAL_DOCS);
  assert.ok(all.includes(`up to ${MAX_MB} MB`) && all.includes(`${MAX_MB} MB at most`));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  assert.ok(all.includes(`${pct(RATES.equity)} a year for shares, ${pct(RATES.debt)} for bonds and ${pct(RATES.gold)} for gold, with prices rising ${pct(INFLATION)}`));
  assert.match(read('backend/stocksense/api/app.py'), new RegExp(`MAX_UPLOAD_BYTES = ${MAX_MB} \\* 1024`));
});

test('nothing claims the site complies with a law or is approved', () => {
  const said = LEGAL_DOCS.flatMap(d => [d.lead, ...d.sections.flatMap(s => s.clauses.map(c => c.text.replace(/\{[^{}]+\}/g, '')))]).join(' ');
  assert.doesNotMatch(said, /compl(y|ies|iant|iance)|in accordance|certified|licen[sc]ed|we guarantee/i);
  assert.doesNotMatch(said, /@[\w-]+\.\w|\b\d{10}\b|Pvt|Private Limited|LLP/);
});

test('gaps are found, and stop the pages from being published as approved', () => {
  assert.deepEqual(partsOf('Run by {owner: name}. {lawyer: question}'), [{ text: 'Run by ' }, { who: 'owner', need: 'name' }, { text: '. ' }, { who: 'lawyer', need: 'question' }]);
  assert.deepEqual(partsOf('Plain.'), [{ text: 'Plain.' }]);
  const full: LegalDoc = { id: 'terms', title: 'T', lead: '', sections: [{ title: 'S', clauses: [{ text: 'Done.', rule: true }] }] };
  assert.equal(notReady([full]), null);
  const open: LegalDoc = { ...full, sections: [{ title: 'S', clauses: [{ text: '{owner: address}' }] }] };
  assert.match(notReady([full, open])!, /1 gaps .*address/);
  assert.equal(gaps([open])[0].doc, 'T');
  assert.deepEqual(LEGAL_DOCS.map(d => `/${d.id}`), LEGAL_LINKS.map(l => l.path));
  assert.equal(PRIVACY.sections.filter(s => s.stored).length, 1);
});

test('docs/legal-review.md is up to date (npm run legal-review)', () => {
  assert.equal(read('docs/legal-review.md').replace(/\r\n/g, '\n'), reviewDoc());
});
