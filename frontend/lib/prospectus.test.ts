// node --test lib/prospectus.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { byLevel, fileProblem, QUOTE_MAX, resultSentence, scanProblem, shortQuote } from './prospectus.ts';

const f = (id: string, severity: string) => ({ id, title: id, severity, summary: '', why: '', evidence: [] });
const clear = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, title: '' }));

test('only a PDF of 60 MB or less is sent', () => {
  assert.equal(fileProblem({ name: 'RHP.PDF', type: '', size: 10 }), null);
  assert.equal(fileProblem({ name: 'download', type: 'application/pdf', size: 10 }), null);
  assert.match(fileProblem({ name: 'rhp.docx', type: '', size: 10 })!, /isn’t a PDF/);
  assert.equal(fileProblem({ name: 'a.pdf', type: '', size: 60 * 1024 * 1024 }), null);
  assert.match(fileProblem({ name: 'a.pdf', type: '', size: 60 * 1024 * 1024 + 1 })!, /over 60 MB/);
});

test('a failure never shows an address or a code', () => {
  const off = scanProblem("The scanner at http://127.0.0.1:8000 isn't reachable.");
  assert.ok(off.offline);
  assert.ok(scanProblem("The scanner isn't reachable.").offline);
  assert.doesNotMatch(off.text, /http|127/);
  assert.doesNotMatch(scanProblem('The scanner returned an error (500).').text, /500/);
  assert.match(scanProblem("Couldn't read this PDF. It may be damaged.").text, /damaged\. Scanned copies/);
  assert.equal(scanProblem('The scanner is busy with other prospectuses. Try again in a minute.').text, 'The scanner is busy with other prospectuses. Try again in a minute.');
});

test('most serious first, minor ones apart', () => {
  const { main, minor } = byLevel([f('a', 'low'), f('b', 'medium'), f('c', 'high'), f('d', 'medium')]);
  assert.deepEqual(main.map(x => x.id), ['c', 'b', 'd']);
  assert.deepEqual(minor.map(x => x.id), ['a']);
});

test('the result in one sentence', () => {
  const say = (levels: string[], n: number, pages = 412) => resultSentence({ pages, findings: levels.map((s, i) => f(String(i), s)), clear: clear(n) });
  assert.equal(say(['high', 'medium', 'high', 'medium'], 8), '4 things to read closely, 2 of them serious. 8 other checks found nothing.');
  assert.equal(say(['high', 'low'], 1), '1 thing to read closely, and it’s serious. 1 other check found nothing.');
  assert.equal(say(['high', 'high'], 0), '2 things to read closely, all of them serious.');
  assert.equal(say(['low'], 11), 'Nothing serious, and 1 minor point. 11 other checks found nothing.');
  assert.equal(say([], 12), 'We found nothing in 12 checks of 412 pages.');
  const some = { pages: 412, findings: [], clear: clear(8), unread: clear(4) };
  assert.equal(resultSentence(some), 'We found nothing in 8 checks of 412 pages. 4 checks couldn’t be made.'); // never "nothing in 12"
});

test('long quotes are cut at a word', () => {
  assert.equal(shortQuote('short'), null);
  const cut = shortQuote('word '.repeat(100))!;
  assert.ok(cut.length <= QUOTE_MAX + 1 && cut.endsWith('word…'));
  assert.ok(shortQuote('x'.repeat(500))!.length <= QUOTE_MAX + 1);
});
