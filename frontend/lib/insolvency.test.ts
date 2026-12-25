// node --test lib/insolvency.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { apart, caseWords, warns, type InsolvencyCase } from './insolvency.ts';

const c = (o: Partial<InsolvencyCase>): InsolvencyCase => ({ status: 'in_insolvency', level: 'stop', why: null, since: '2025-06-18', date: '2025-07-23', quote: 'q', link: null, ...o });

test('insolvency says who runs it, since when, and where shareholders stand', () => {
  const w = caseWords(c({}))!;
  assert.equal(w.tag, 'In insolvency');
  assert.match(w.text, /first filing we found about it is from 18 June 2025/);
  assert.match(w.text, /often get little or nothing/);
  assert.doesNotMatch(caseWords(c({ since: null }))!.text, /first filing/);
});

test('only a running case or liquidation is stated as a fact', () => {
  for (const o of [{ status: 'open_case', why: 'admitted' }, { status: 'open_case', why: 'stayed' }, { status: 'open_case', why: 'quiet' }, { status: 'open_case', why: 'projects' }, { status: 'petition' }, { status: 'ended' }, { status: 'unclear' }, { status: 'plan_approved' }] as Partial<InsolvencyCase>[]) {
    const w = caseWords(c({ level: 'note', ...o }))!;
    assert.doesNotMatch(w.head, /This company is in insolvency/);
    assert.match(w.text, /23 July 2025/);
  }
  assert.equal(caseWords(null), null);
  assert.equal(caseWords(undefined), null);
});

test('a case cut down to some projects is not called the company’s', () => {
  const w = caseWords(c({ status: 'open_case', level: 'caution', why: 'projects' }))!;
  assert.equal(w.head, 'Part of this company is in insolvency');
  assert.match(w.text, /some of its projects/);
});

test('lists warn for a case that is open, not for a request or one that ended', () => {
  assert.equal(warns(c({})), true);
  assert.equal(warns(c({ status: 'open_case', level: 'caution' })), true);
  assert.equal(warns(c({ status: 'petition', level: 'note' })), false);
  assert.equal(warns(undefined), false);
  const { usual, closed } = apart([{ n: 1, i: c({}) }, { n: 2, i: null }, { n: 3, i: c({ level: 'note' }) }], x => x.i);
  assert.deepEqual([usual.map(x => x.n), closed.map(x => x.n)], [[2, 3], [1]]);
});
