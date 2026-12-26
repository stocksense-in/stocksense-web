// node --test lib/owner.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addFund, addStock, emptyHoldings, importPaper, judgesSpread, SPREAD_FROM } from './checkup.ts';
import { lessonById } from './course.ts';
import { ending, next, steps } from './journey.ts';
import { choosePath, emptyOwner, isEmpty, JUDGED_FROM, onOwnerPath, ownerSteps, parseOwner, saw, type OwnerFacts } from './owner.ts';

const same = assert.deepEqual;
const none: OwnerFacts = { shares: 0, holdings: 0, complete: false, seen: [], selling: { href: '/course/selling', done: false }, plans: 0 };
const all: OwnerFacts = { shares: 4, holdings: 4, complete: false, seen: ['checks', 'spread'], selling: { href: '/course/selling', done: true }, plans: 1 };
const at = (f: Partial<OwnerFacts>, id: string) => ownerSteps({ ...none, ...f }).find(s => s.id === id)!;

test('listing shares gives the path without asking; a press does too, and one more takes it back', () => {
  const s = emptyOwner();
  assert.equal(onOwnerPath(s, 0), false);
  assert.equal(onOwnerPath(s, 1), true);
  const on = choosePath(s, true, 0);
  assert.equal(onOwnerPath(on, 0), true);
  const off = choosePath(on, false, 0);
  assert.equal(onOwnerPath(off, 0), false);
  assert.ok(isEmpty(off)); // nothing left behind
  assert.equal(onOwnerPath(off, 3), true); // shares listed later still count
});

test('someone with shares listed who wants the usual path keeps it, until they press again', () => {
  const usual = choosePath(emptyOwner(), false, 5);
  assert.equal(onOwnerPath(usual, 5), false);
  assert.equal(onOwnerPath(parseOwner(JSON.stringify(usual)), 6), false);
  assert.equal(onOwnerPath(choosePath(usual, true, 5), 5), true);
  same(choosePath({ ...usual, seen: ['checks'] }, true, 5).seen, ['checks']); // what was read stays read
});

test('damaged data reads as nothing chosen, and never throws', () => {
  for (const raw of [null, '', '{', 'null', '7', '[]', '"owner"', '{"version":2,"path":"owner"}']) same(parseOwner(raw), emptyOwner(), String(raw));
  same(parseOwner('{"version":1,"path":"boss","seen":"checks"}'), emptyOwner());
  same(parseOwner('{"version":1,"path":"owner","seen":["spread",4,"spread","x"]}'), { version: 1, path: 'owner', seen: ['spread'] });
  const kept = saw(choosePath(emptyOwner(), true, 0), 'checks');
  same(parseOwner(JSON.stringify(kept)), kept);
  assert.equal(saw(kept, 'checks'), kept); // nothing to save again
});

test('five steps in order, and each is done by what the browser holds', () => {
  const s = ownerSteps(none);
  same(s.map(x => [x.id, x.page, x.done]), [['list', 'checkup', false], ['checks', 'checkup', false], ['spread', 'checkup', false], ['selling', 'course', false], ['rest', 'invest', false]]);
  assert.equal(next(ownerSteps({ ...none, shares: 1, holdings: 1 }))?.id, 'checks');
  assert.equal(next(ownerSteps(all)), null);
  same(ownerSteps(all).map(x => x.progress), ['4 listed', 'read', 'read', 'lesson done', '1 goal']);
  // A list that was emptied again has nothing to check.
  same(ownerSteps({ ...all, shares: 0, holdings: 0 }).map(x => x.done), [false, false, false, true, true]);
});

test('one company is judged on the page from the same number of holdings as here', () => {
  assert.equal(JUDGED_FROM, SPREAD_FROM);
  for (const holdings of [1, 2, 3, 9]) for (const complete of [true, false]) {
    assert.equal(at({ shares: 1, holdings, complete }, 'spread').href === '/checkup?look=company', judgesSpread(holdings, complete));
  }
  assert.equal(at({ shares: 1, holdings: 1 }, 'spread').action, 'Finish the list');
});

test('the lesson is there, takes the five minutes it says, and no step names a share or tells anyone to trade', () => {
  assert.equal(lessonById('selling')?.minutes, 5);
  for (const f of [none, { ...none, shares: 1, holdings: 1 }, all]) for (const s of ownerSteps(f)) {
    assert.doesNotMatch(`${s.title} ${s.action} ${s.why}`, /\b(sell now|buy more now|you should|best|recommend\w*|top pick)\b/i);
  }
});

test('practice shares are nobody’s own', () => {
  const real = (s: ReturnType<typeof emptyHoldings>) => s.holdings.filter(h => h.kind === 'stock' && h.from !== 'paper').length;
  const practice = importPaper(emptyHoldings(), { cash: 100, positions: [{ symbol: 'INFY', qty: 2, avgCost: 1500 }], trades: [] } as unknown as Parameters<typeof importPaper>[1]);
  assert.equal(practice.holdings.length, 1);
  assert.equal(real(practice), 0);
  assert.equal(real(addStock(practice, { symbol: 'TCS', qty: 1, avg: 3000 })), 1);
  assert.equal(real(addFund(emptyHoldings(), { code: 1, name: 'An index fund', invested: 500, units: 5, value: null })), 0);
});

test('at the end an owner is led on to the usual path, or back to the list when that is done too', () => {
  const usual = steps({ lessonsDone: 0, lessonsTotal: 9, goals: 0, profile: false, paperTrades: 0, watched: 0, rehearsals: 0 });
  const end = ending(ownerSteps(all), next(usual));
  same([end.page, end.action], ['course', 'Start the course']);
  same([ending(ownerSteps(all)).page, ending(ownerSteps(all)).action], ['checkup', 'Open what I own']);
});
