// node --test lib/journey.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { doneCount, ending, next, steps } from './journey.ts';

const blank = { lessonsDone: 0, lessonsTotal: 9, goals: 0, profile: false, paperTrades: 0, watched: 0 };

test('a new visitor starts with the course', () => {
  const s = steps(blank);
  assert.equal(next(s)?.id, 'learn');
  assert.equal(next(s)?.action, 'Start the course');
  assert.equal(doneCount(s), 0);
});

test('steps can be done in any order; the next is the first not done', () => {
  const s = steps({ ...blank, lessonsDone: 4, profile: true, paperTrades: 2 });
  assert.equal(next(s)?.id, 'learn');
  assert.equal(next(s)?.action, 'Continue the course');
  assert.equal(next(steps({ ...blank, lessonsDone: 9, profile: true }))?.id, 'goals');
  assert.equal(steps({ ...blank, paperTrades: 1 })[3].progress, '1 trade');
});

test('everything done leaves no next step', () => {
  const s = steps({ lessonsDone: 9, lessonsTotal: 9, goals: 2, profile: true, paperTrades: 5, watched: 3 });
  assert.equal(next(s), null);
  assert.equal(doneCount(s), 5);
});

test('a course with no lessons is never counted as finished', () => {
  assert.equal(steps({ ...blank, lessonsTotal: 0 })[0].done, false);
});

test('the rehearsal of a real order comes after practice, and only where it is counted', () => {
  assert.ok(!steps(blank).some(x => x.id === 'order')); // the classic look, which has no such page
  const s = steps({ ...blank, rehearsals: 0 });
  assert.deepEqual(s.map(x => x.id), ['learn', 'goals', 'practise', 'order', 'shortlist']);
  assert.equal(s[3].done, false);
  assert.deepEqual([steps(blank)[3].action, s[2].action], ['Make a paper trade', 'Practise buying a share']); // each look's own name
  assert.deepEqual([steps({ ...blank, rehearsals: 2 })[3].done, steps({ ...blank, rehearsals: 2 })[3].progress], [true, '2 rehearsed']);
});

test('the new look plans on one page and asks for no profile by itself; the classic look keeps both steps', () => {
  const s = steps({ ...blank, rehearsals: 0 });
  assert.deepEqual([s[1].page, s[1].action], ['invest', 'Make a plan']);
  assert.equal(steps({ ...blank, rehearsals: 0, goals: 1 })[1].page, 'goals'); // once made, the step leads to it and doesn't ask again
  assert.deepEqual(steps(blank).slice(1, 3).map(x => x.page), ['goals', 'profile']);
});

test('the first step opens the lesson to go on with', () => {
  const lesson = { n: 3, title: 'Opening an account', minutes: 4, href: '/course/demat' };
  const [s] = steps({ ...blank, lessonsDone: 2, rehearsals: 0, lesson });
  assert.deepEqual([s.action, s.href, s.why], ['Go on with lesson 3', '/course/demat', 'Opening an account, 4 minutes.']);
  assert.equal(steps({ ...blank, rehearsals: 0, lesson: { ...lesson, n: 1 } })[0].action, 'Start lesson 1');
});

test('someone with a plan rehearses buying a fund; an order rehearsed already counts too', () => {
  const fund = { href: '/first-sip?goal=1', been: false }, at = (f: object) => steps({ ...blank, rehearsals: 0, ...f })[3];
  assert.deepEqual([at({ fund }).page, at({ fund }).href, at({ fund }).done], ['sip', '/first-sip?goal=1', false]);
  assert.equal(at({ fund: { ...fund, been: true } }).done, true);
  assert.deepEqual([at({ fund, rehearsals: 1 }).page, at({ fund, rehearsals: 1 }).done], ['order', true]);
  assert.equal(at({}).page, 'order');
});

test('a plan with funds only ends with following it, not with a list of stocks', () => {
  const last = (f: object) => steps({ ...blank, rehearsals: 0, goals: 1, ...f }).at(-1)!;
  const fundsOnly = { href: '/goals?goal=1', followed: false };
  assert.deepEqual([last({ fundsOnly }).id, last({ fundsOnly }).page, last({ fundsOnly }).href, last({ fundsOnly }).done], ['follow', 'goals', '/goals?goal=1', false]);
  assert.equal(last({ fundsOnly: { ...fundsOnly, followed: true } }).done, true);
  assert.equal(steps({ ...blank, rehearsals: 0, fundsOnly })[2].action, 'Practise buying a fund');
  assert.equal(last({}).id, 'shortlist');
  // Someone who watches a company already keeps the step they have done.
  assert.deepEqual([last({ fundsOnly, watched: 2 }).id, last({ fundsOnly, watched: 2 }).done], ['shortlist', true]);
  assert.equal(steps(blank).length, 5);
});

test('the end of a path says what fits it, and leads to the list for the kind of thing they buy', () => {
  const s = (f: object) => steps({ ...blank, rehearsals: 1, ...f });
  assert.deepEqual([ending(s({ watched: 1 })).page, ending(s({ watched: 1 })).query], ['order', '#before-real']);
  assert.match(ending(s({ watched: 1 })).why, /seven questions about a company/);
  const funds = ending(s({ fundsOnly: { href: '/goals?goal=1', followed: true } }));
  assert.equal(funds.page, 'sip');
  assert.doesNotMatch(funds.why, /compan/);
});
