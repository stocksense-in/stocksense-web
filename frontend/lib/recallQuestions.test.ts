// node --test lib/recallQuestions.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compound, COURSES, rupees } from './course.ts';
import { partOf, RECALL, type RecallQuestion } from './recallQuestions.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';

const LESSONS = COURSES.flatMap(c => c.lessons);
const ALL = LESSONS.flatMap(l => (RECALL[l.id] ?? []).map(q => ({ l, q })));
const byId = (id: string): RecallQuestion => ALL.find(x => x.q.id === id)!.q;
const right = (q: RecallQuestion) => q.options.findIndex(o => o.correct);

test('every lesson has three questions of its own, and nothing else has any', () => {
  assert.deepEqual(Object.keys(RECALL), LESSONS.map(l => l.id));
  for (const l of LESSONS) assert.equal(RECALL[l.id].length, 3, l.id);
  assert.equal(new Set(ALL.map(x => x.q.id)).size, ALL.length, 'an id twice');
});

test('each has three different answers, one of them right, and a reason', () => {
  for (const { q } of ALL) {
    assert.equal(q.options.length, 3, q.id);
    assert.equal(q.options.filter(o => o.correct).length, 1, q.id);
    assert.equal(new Set(q.options.map(o => o.text)).size, 3, q.id);
    assert.ok(q.q.endsWith('?') && q.why.length > 40, q.id);
  }
});

test('each points at one paragraph of its lesson that is really there', () => {
  for (const { l, q } of ALL) {
    assert.equal(l.body.filter(p => p.includes(q.from)).length, 1, `${q.id}: “${q.from}” should be in one paragraph of “${l.title}”. If the lesson changed, read the question again`);
    assert.ok(partOf(l, q) >= 1, q.id);
  }
  assert.equal(partOf(LESSONS[0], { ...ALL[0].q, from: 'not in the lesson' }), 0);
});

test('none is a question of the lesson’s own quiz', () => {
  const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const quiz = new Set(LESSONS.flatMap(l => l.quiz.map(q => same(q.q))));
  for (const { q } of ALL) assert.ok(!quiz.has(same(q.q)), q.id);
});

test('neither its place nor its length gives the right answer away', () => {
  const places = [0, 1, 2].map(i => ALL.filter(x => right(x.q) === i).length);
  for (const n of places) assert.ok(n >= 15 && n <= 19, `places: ${places}`);
  for (const l of LESSONS) assert.ok(new Set(RECALL[l.id].map(right)).size === 3, `${l.id}: the right answers share a place`);
  // Only where it stands out: by more than six letters, and alone.
  const alone = (end: (...n: number[]) => number) => ALL.filter(({ q }) => {
    const n = q.options.map(o => o.text.length), x = n[right(q)];
    return Math.max(...n) - Math.min(...n) > 6 && x === end(...n) && n.filter(y => y === x).length === 1;
  }).length;
  const [longest, shortest] = [alone(Math.max), alone(Math.min)];
  assert.ok(longest <= ALL.length / 3, `the right answer is the longest in ${longest} of ${ALL.length}`);
  assert.ok(shortest <= ALL.length / 3, `the right answer is the shortest in ${shortest} of ${ALL.length}`);
});

test('nobody is told what to buy', () => {
  for (const { q } of ALL) assert.doesNotMatch([q.q, q.why, ...q.options.map(o => o.text)].join(' '), /\b(best|recommend|top pick|must buy)\b/i, q.id);
});

const R = rulesOn(TEXT_DAY);
// The answer each case works out to. Whoever changes a figure in a question has to change it here too.
const worked: Record<string, string> = {
  'why-2': `After ${2 * 72 / 6} years`,
  'opt-1': '₹5 lakh',
  'buy-3': `You lost ${rupees(12 + 26 - 30)}`,
  'siz-1': `${100 * 30_000 * 0.1 / 200_000}%`,
  'siz-3': rupees(4 * 20_000 * 0.3),
  'sip-1': String(1000 / 50 + 1000 / 40),
  'sip-2': `Bringing his savings to about ${rupees(6 * 25_000)}`,
  'mis-1': `With nothing left, and ${rupees(80_000 - 100_000 * 0.75)} owed`,
  'mis-2': `The one who traded is ${rupees(12 * 130)} behind`,
  'tax-1': rupees((225_000 - R.exempt) * R.long),
  'tax-3': `${rupees(60_000 * R.short)} less`,
  'res-1': `About ${Math.round(100 * (88 / 80 - 1))}% a year`,
  'res-2': `It earned ₹${40 - (55 - 20)} crore less`,
  'che-1': rupees(70_000 - 50_000),
  'che-3': `${100 * 30_000 / (9 * 10_000 + 30_000)}%`,
  'sel-1': `About ${Math.round(100 * (200 / 150 - 1))}%`,
  'cho-1': rupees(200_000 * (0.015 - 0.003)),
  'ipo-1': `₹${1000 - 800} crore`,
  'ipo-2': `A 1 in ${300_000 / 60_000} chance of one lot`,
  'ipo-3': rupees(20_000 - 14_800),
  'tip-1': rupees(Math.round(compound(10_000, 3, 52) / 500) * 500),
  'tip-3': rupees(500 * 9),
};
test('the cases with figures come out as the right answer says', () => {
  for (const [id, answer] of Object.entries(worked)) assert.equal(byId(id).options[right(byId(id))].text, answer, id);
});

test('the figures in the reasons are right too', () => {
  const says = (id: string, ...parts: string[]) => { for (const p of parts) assert.ok(byId(id).why.includes(p), `${id}: ${p}`); };
  says('why-1', rupees(50_000 * 1.06), rupees(50_000 * 1.04));
  says('why-3', `₹${Math.round(compound(100_000, 10, 40) / 1e5)} lakh`, `₹${(compound(200_000, 10, 20) / 1e5).toFixed(1)} lakh`);
  says('opt-2', `${(7 * 0.7).toFixed(1)}%`);
  says('dem-2', rupees(4 * 20));
  says('rea-1', `P/E of ${600 / 30}`);
  says('rea-2', `₹${100 * 20 / 200} of every ₹100`, `only ₹${100 * 25 / 500}`);
  says('tax-1', rupees(225_000 * R.long));
  says('res-1', `${Math.round(100 * (88 / 50 - 1))}%`);
  says('cho-1', rupees(200_000 * 0.003), rupees(200_000 * 0.015));
  says('tip-3', rupees(500 * 30 - 500 * 9));
});
