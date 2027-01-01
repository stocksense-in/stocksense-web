// node --test lib/courseHindi.test.ts
// Holds the Hindi lessons to the English ones. What these can't tell is whether a sentence means the same, or sounds right:
// docs/hindi-review.md is for that.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { chargesExplained, LESSONS, lessonsOn, splitLead, START, tryOf, TRY_LABEL } from './course.ts';
import { chargesInHindi, HINDI, TRANSLATED_ON, WORDS } from './courseHindi.ts';
import { figures, hindiText, pairUp, partsOf, problems, reviewSheet, sourceHash } from './courseLang.ts';
import { CHARGES } from './paper.ts';

const repo = (p: string) => new URL(`../../${p}`, import.meta.url);
const read = (p: string) => readFileSync(repo(p), 'utf8').replace(/\r\n/g, '\n');
const pairs = pairUp(LESSONS, lessonsOn(TRANSLATED_ON), HINDI, tryOf, { en: chargesExplained(CHARGES), hi: chargesInHindi(CHARGES) });
const all: [where: string, text: string][] = [
  ...pairs.flatMap(p => partsOf(hindiText(p)!).map((x): [string, string] => [`${p.id}, ${x.what}`, x.text])),
  ...Object.entries(WORDS),
];

test('every lesson of the first course is translated, and nothing else is', () => {
  assert.deepEqual(Object.keys(HINDI), LESSONS.map(l => l.id));
});

for (const p of pairs) {
  test(`${p.id}: the same parts, answers and figures as the English`, () => assert.deepEqual(problems(p.english, hindiText(p)!), []));
  test(`${p.id}: translated from the English as it is now`, () => {
    const now = sourceHash(p.then);
    assert.equal(p.hindi!.source, now, `The English of “${p.id}” has changed, so its Hindi may be out of date. Read the change, correct the Hindi in lib/courseHindi.ts, then set its source to '${now}'`);
  });
}

test('the charges are quoted at the same rates, whatever they become', () => {
  const other = { stt: 0.002, exchange: 0.0000411, sebi: 0.000002, stamp: 0.0003, gst: 0.12, dp: 20.5 };
  const en = chargesExplained(other), hi = chargesInHindi(other);
  assert.equal(hi.length, en.length);
  en.forEach((line, i) => assert.deepEqual(figures(hi[i]), figures(line), line));
});

test('a paragraph that opens with a term in English opens with one in Hindi', () => {
  for (const p of pairs) p.english.body.forEach((en, i) => assert.equal(!!splitLead(p.hindi!.body[i])[0], !!splitLead(en)[0], `${p.id}, paragraph ${i + 1}: what stands before the first colon is set in bold when it is 45 letters or fewer`));
});

test('it is written in one way: one spelling, danda for a full stop, Latin digits', () => {
  for (const [where, s] of all) {
    assert.equal(s, s.normalize('NFC'), `${where}: letters with a dot have to be stored the usual way (NFC)`);
    assert.doesNotMatch(s, /[०-९]/, `${where}: digits`);
    assert.doesNotMatch(s, /[\u0900-\u097F]\.(\s|$)/, `${where}: a full stop after Hindi`);
    assert.doesNotMatch(s, /\d।/, `${where}: a danda after a digit reads as a 1`);
    assert.doesNotMatch(s, / {2}| [,।]|[\u200B-\u200F]/, `${where}: spaces`);
    assert.doesNotMatch(s, /ज्यादा|बाजार|फंड|फीस|मुनाफा|जरूर|नुक़सान|ख़र्च|रक़म|सिर्फ(?!़)|चीज(?!़)|कर्ज(?!़)|तरफ(?!़)|महंगाई|पांच|जांच|हिंदी/, `${where}: spelling`);
  }
});

test('no lesson uses a word the glossary rules out', () => {
  const rows = read('docs/hindi-glossary.md').split('\n').filter(l => /^\| /.test(l) && !/Don’t write|Don't write/.test(l)).map(l => l.split('|').map(c => c.trim()));
  const out = rows.flatMap(r => (r[4] ?? '').split(',').map(w => w.trim()).filter(Boolean).map(w => ({ w, use: r[2] })));
  assert.ok(out.length > 40, String(out.length));
  for (const { w, use } of out) for (const [where, s] of all) assert.ok(!s.includes(w), `${where}: “${w}”, where the glossary has “${use}”`);
});

test('nobody is told what to buy, or that anything is sure', () => {
  for (const [where, s] of all) assert.doesNotMatch(s, /ज़रूर खरीदें|पक्का मुनाफ़ा|गारंटी के साथ|बेस्ट|टॉप/, where);
});

// ── The words around the lessons ──

/** Every line the course's own components ask for in Hindi. */
const dir = 'frontend/components/next/pages/course';
const asked = new Set(readdirSync(repo(dir)).flatMap(f => [...read(`${dir}/${f}`).matchAll(/\bt\(\s*'((?:[^'\\]|\\.)+)'/g)].map(m => m[1])));

test('every line the course’s pages ask for has its Hindi, and none is left over', () => {
  // These reach t() by name.
  for (const g of START.groups) asked.add(g.title);
  asked.add(START.title);
  asked.add(/^  start: '(.+)',$/m.exec(read(`${dir}/LessonList.tsx`))![1]);
  for (const l of LESSONS) asked.add(TRY_LABEL[tryOf(l).page]!);
  assert.deepEqual([...asked].filter(x => !(x in WORDS)), [], 'not translated');
  assert.deepEqual(Object.keys(WORDS).filter(x => !asked.has(x)), [], 'asked for by nothing');
});

test('those lines hold the same figures and the same names in braces', () => {
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [en, hi] of Object.entries(WORDS)) {
    assert.deepEqual(names(hi), names(en), en);
    assert.deepEqual(figures(hi), figures(en), en);
  }
});

test('the Hindi is only ever loaded by the server’s pages for it', () => {
  const files = (d: string): string[] => readdirSync(repo(d)).flatMap(f => {
    const p = `${d}/${f}`;
    return statSync(repo(p)).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
  const users = ['frontend/app', 'frontend/components', 'frontend/lib'].flatMap(files).filter(p => /from '[^']*\/courseHindi'/.test(read(p)));
  assert.deepEqual(users, ['frontend/app/course/hi/hindi.ts']);
  assert.doesNotMatch(read(users[0]), /'use client'/);
});

test('docs/hindi-review.md is up to date (npm run hindi-review)', () => {
  assert.equal(read('docs/hindi-review.md'), reviewSheet(pairs, WORDS));
});
