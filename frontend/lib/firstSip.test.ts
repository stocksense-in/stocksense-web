// node --test lib/firstSip.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  answered, asked, buys, CHECKS, emptySaved, firstDate, isLiquid, limitOf, mainPart, middle, missed, move, NAMES, outgrows, parseSaved, paysCommission, planName, planQuery, pricing,
  raisedEnd, raisedTo, sale, sellAfter, sincePay, STAGES, start, statementBy, workingAfter, workingFrom, type Run, type Saved, type SipFund,
} from './firstSip.ts';
import { outcomes } from './regular.ts';

const FUND: SipFund = { code: 119551, name: 'Example Flexi Cap Fund', category: 'Flexi Cap', nav: 100, navDate: '2026-12-23', regularNav: 90, gap: 1.3, gapYears: 5, from: 'fund', rate: 0.11, shares: 1 };
const open = () => false;
const christmas = (d: string) => d === '2026-12-25';
const begun = (): Saved => start(emptySaved(), { purpose: 'Home', goal: 1, fund: FUND, amount: 5000, years: 7 });
const set = (s: Saved, r: Partial<Run>): Saved => ({ ...s, now: { ...s.now!, ...r } });
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a step opens only when the one before is answered', () => {
  let s = begun();
  assert.equal(move(s, 1).now!.stage, 'kyc');
  const answers: Partial<Run>[] = [{ kyc: 'validated' }, { place: 'house' }, { pick: 'direct' }, { mode: 'sip', limit: 'double' }, { when: 'morning' }, {}];
  for (const [i, a] of answers.entries()) {
    s = move(set(s, a), 1);
    assert.equal(s.now!.stage, STAGES[i + 1]);
  }
  assert.equal(move(s, 1), s);
  assert.equal(move(s, -1).now!.stage, 'later');
  assert.equal(move(begun(), -1).now, null);
});

test('a SIP needs a limit; a one-time payment has no mandate', () => {
  const r = begun().now!;
  assert.ok(!answered({ ...r, mode: 'sip' }, 'pay'));
  assert.ok(answered({ ...r, mode: 'sip', limit: 'exact' }, 'pay') && answered({ ...r, mode: 'once' }, 'pay'));
});

test('what was saved comes back whole, and anything broken is left out', () => {
  const s = set(begun(), { kyc: 'registered', place: 'app', stage: 'plan', day: 7, payday: 0 });
  assert.deepEqual(parseSaved(JSON.stringify({ ...s, checks: ['kyc', 'nope'] })), { ...s, checks: ['kyc'] });
  for (const raw of [null, '', 'x', '[]', '7', '{"now":5}', '{"now":{"fund":{}}}']) assert.equal(parseSaved(raw).now, null, String(raw));
  const bad = (r: object) => parseSaved(JSON.stringify({ ...s, now: { ...s.now, ...r } })).now;
  assert.equal(bad({ amount: 1 }), null);
  assert.equal(bad({ years: 99 }), null);
  assert.equal(bad({ stage: 'gone' }), null);
  assert.equal(bad({ fund: { ...FUND, nav: -1 } }), null);
  assert.equal(bad({ day: 31, kyc: 'other' })!.day, 5);
  // An answer that was lost sends them back to its question, not past it.
  assert.equal(bad({ kyc: 'other' })!.stage, 'kyc');
});

test('what the address asks for is checked before it is used', () => {
  const q = (s: string) => asked(new URLSearchParams(s));
  assert.deepEqual(q('amount=5000&years=7&kind=Flexi Cap Fund'), { goal: null, fund: null, amount: 5000, years: 7, kind: 'Flexi Cap Fund' });
  assert.deepEqual(q('goal=2&fund=119551'), { goal: 2, fund: 119551, amount: null, years: null, kind: null });
  assert.deepEqual(q('amount=-5&years=0&goal=x&fund=1.5'), { goal: null, fund: null, amount: null, years: null, kind: null });
  assert.equal(asked(null).goal, null);
});

test('a first SIP goes into the largest kind of what most of a plan is in', () => {
  const parts = [{ asset: 'debt', kind: 'Corporate Bond Fund', amount: 3500 }, { asset: 'equity', kind: 'Index Fund (NIFTY 50)', amount: 2750 }, { asset: 'equity', kind: 'Flexi Cap Fund', amount: 1375 }, { asset: 'stocks', kind: 'Direct stocks', amount: 9000 }];
  const main = mainPart(parts, k => k !== 'Direct stocks')!;
  assert.equal(main.kind, 'Index Fund (NIFTY 50)');
  assert.deepEqual(asked(new URLSearchParams(planQuery(main, 7.2))), { goal: null, fund: null, amount: 2750, years: 7, kind: 'Index Fund (NIFTY 50)' });
  assert.equal(mainPart([], () => true), null);
});

test('four look-alike names, two of which pay a commission', () => {
  assert.equal(planName('ABC Fund', 'direct'), 'ABC Fund - Direct Plan - Growth');
  assert.deepEqual(NAMES.filter(n => paysCommission(n.id)).map(n => n.id), ['plain', 'regular']);
  assert.ok(NAMES.at(-1)!.id === 'direct');
  assert.deepEqual([middle([]), middle([3]), middle([3, 1, 2]), middle([4, 1, 2, 3])], [null, 3, 2, 2.5]);
});

test('dates fall on days fund houses work', () => {
  assert.equal(workingFrom('2026-12-25', christmas), '2026-12-28'); // a Friday holiday, then the weekend
  assert.equal(workingAfter('2026-12-24', 1, christmas), '2026-12-28');
  assert.deepEqual(firstDate(5, '2026-12-25', open), { asked: '2027-01-05', taken: '2027-01-05' });
  assert.deepEqual(firstDate(2, '2026-12-25', open), { asked: '2027-01-02', taken: '2027-01-04' }); // a Saturday
  assert.deepEqual(firstDate(28, '2026-12-25', open), { asked: '2027-01-28', taken: '2027-01-28' }); // 28 December is too soon
  assert.equal(statementBy('2026-12-28'), '2027-01-15');
  assert.equal(statementBy('2026-11-03'), '2026-12-15');
});

test('days since payday wrap around the month', () => {
  assert.deepEqual([sincePay(5, 1), sincePay(5, 0), sincePay(1, 1), sincePay(28, 1), sincePay(3, 28), sincePay(1, 5)], [4, 5, 0, 27, 5, 26]);
});

test('the day the money arrives decides the NAV', () => {
  const at = (when: 'morning' | 'late' | 'weekend', liquid = false) => pricing(when, '2026-12-23', liquid, christmas); // a Wednesday
  assert.deepEqual(at('morning'), { sent: '2026-12-23', navDay: '2026-12-23', missed: false });
  assert.deepEqual(at('late'), { sent: '2026-12-23', navDay: '2026-12-24', missed: true });
  assert.deepEqual(at('weekend'), { sent: '2026-12-26', navDay: '2026-12-28', missed: true });
  assert.equal(pricing('late', '2026-12-24', false, christmas).navDay, '2026-12-28');
  assert.equal(at('morning', true).navDay, '2026-12-22');
  assert.equal(at('late', true).navDay, '2026-12-23');
  assert.ok(isLiquid('Liquid') && isLiquid('Overnight') && !isLiquid('Flexi Cap'));
});

test('stamp duty comes out first, and units are never rounded up', () => {
  assert.deepEqual(buys(100_000, 100), { stamp: 5, units: 999.95 });
  assert.deepEqual(buys(5000, 37.1234), { stamp: 0.25, units: 134.679 });
  for (const [a, n] of [[100, 0.0123], [999, 17.0122], [1_000_000, 4321.98]]) assert.ok(buys(a, n).units * n <= a);
});

test('a limit the same as the instalment stops the first raise', () => {
  assert.equal(outgrows(5000, 10, limitOf('exact', 5000), 7), 2);
  assert.equal(outgrows(5000, 0, limitOf('exact', 5000), 7), null);
  assert.equal(raisedTo(5000, 10, 7), 9740);
  assert.equal(outgrows(5000, 10, limitOf('double', 5000), 20), 9); // ₹10,720 in the ninth year
  assert.equal(outgrows(5000, 10, limitOf('double', 5000), 7), null);
  assert.equal(limitOf('lakh', 5000), 100_000);
  assert.equal(limitOf('lakh', 80_000), 160_000);
});

test('without raises, the end is the same as the regular-or-direct page works out', () => {
  const flat = raisedEnd(5000, 0, 7, 0.11), same = outcomes({ monthly: 5000, years: 7, rate: 0.11, gap: 0 });
  near(flat.value, same.direct);
  assert.equal(flat.put, 420_000);
  assert.ok(raisedEnd(5000, 10, 7, 0.11).value > flat.value);
  near(missed(5000, 84, 0, 7, 0.11), flat.value);
  assert.equal(missed(5000, 3, 84, 7, 0.11), 0);
});

test('each instalment has its own clock for the exit load and for tax', () => {
  const early = sale(5000, 8, 0.11, 12), two = sale(5000, 24, 0.11, 12);
  assert.equal(early.loaded, 8);
  near(early.load, early.value * 0.01);
  assert.equal(early.long, 0);
  assert.equal(two.loaded, 11); // the 13 oldest are past 12 months
  assert.ok(two.long > 0 && two.short > 0);
  near(two.value - two.load - two.put, two.long + two.short);
  near(sale(5000, 24, 0.11, 12, true).value, 5000 * 1.11 ** 2);
  assert.equal(sale(5000, 24, 0.07, null).long, 0); // bond funds never become long-term
  assert.deepEqual([sellAfter('early', 7), sellAfter('two', 7), sellAfter('end', 7)], [8, 24, 84]);
});

test('the list for real money has no repeats', () => assert.equal(new Set(CHECKS.map(c => c.id)).size, CHECKS.length));

test('a rehearsal taken to the end is remembered after it is cleared, and one finished before this was kept counts', () => {
  const run = { purpose: 'A goal', goal: 1, fund: FUND, amount: 5000, years: 7, stage: 'later', day: 5, payday: 1, raise: 10, kyc: 'new', place: 'house', pick: 'direct', mode: 'sip', limit: 'double', when: 'morning', bounce: 'ready', fall: 'carry', sell: 'end' } as Run;
  const s = move({ ...emptySaved(), now: run }, 1);
  assert.deepEqual([s.now?.stage, s.been], ['done', true]);
  assert.equal(parseSaved(JSON.stringify({ ...s, now: null })).been, true);
  const older = { v: s.v, now: s.now, checks: s.checks };
  assert.equal(parseSaved(JSON.stringify(older)).been, true);
  assert.equal(parseSaved(JSON.stringify({ v: 1, now: null, checks: [] })).been, false);
});
