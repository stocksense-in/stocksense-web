import assert from 'node:assert/strict';
import test from 'node:test';
import { type Became, becameParts, becameText, heldText, wasText } from './oldSymbol.ts';

const pv = { symbol: 'TMPV', name: 'Tata Motors Passenger Vehicles Limited', page: true }, cv = { symbol: 'TMCV', name: 'Tata Motors Limited', page: true };
const base: Became = { symbol: 'TATAMOTORS', what: 'split', name: 'Tata Motors Ltd', isin: null, on: '2025-10-24', last: '2025-10-23', into: [pv, cv] };

test('each kind of change is one sentence', () => {
  assert.equal(becameText(base), 'Tata Motors Ltd split up: since 24 October 2025 it trades as Tata Motors Passenger Vehicles Limited (TMPV), and the part split off trades on its own as Tata Motors Limited (TMCV).');
  assert.equal(becameText({ ...base, into: [pv] }), 'Tata Motors Ltd split off part of its business, and since 24 October 2025 it trades as Tata Motors Passenger Vehicles Limited (TMPV).');
  assert.equal(becameText({ ...base, symbol: 'ZOMATO', name: 'Zomato Ltd', what: 'renamed', on: '2025-04-09', into: [{ symbol: 'ETERNAL', name: 'Eternal Limited', page: true }] }), 'Its symbol on NSE changed on 9 April 2025: ZOMATO is now Eternal Limited (ETERNAL).');
  assert.equal(becameText({ ...base, name: 'Cigniti Technologies Limited', what: 'merged', on: '2026-05-14', into: [{ symbol: 'COFORGE', name: 'Coforge Limited', page: true }] }), 'Cigniti Technologies Limited merged into Coforge Limited (COFORGE), and its own shares last traded on 14 May 2026.');
});

test('a merger whose other side isn’t known says so', () => {
  const text = becameText({ ...base, symbol: 'GSPL', name: null, what: 'merged', on: '2026-05-11', into: [] });
  assert.equal(text, 'GSPL merged with another company, and its shares last traded on 11 May 2026: the filings we have don’t name the other company.');
});

test('the companies come apart from the words, for links', () => {
  assert.deepEqual(becameParts(base).filter(p => typeof p !== 'string'), [pv, cv]);
  assert.ok(!becameText({ ...base, into: [] }).includes('undefined'));
});

test('it never says how many shares someone got', () => {
  for (const what of ['split', 'merged']) assert.match(heldText({ ...base, what }), /We don’t have how many/);
  assert.equal(wasText(null), null);
  assert.deepEqual(['renamed', 'split', 'merged'].map(what => wasText({ symbol: 'OLD', what })), ['was OLD', 'from the split of OLD', 'OLD merged into it']);
});

test('shares stopped for a rescue plan are not called a merger', () => {
  const b = { ...base, symbol: 'SANCO', name: 'Sanco Industries Limited', what: 'plan', on: '2026-06-04', into: [] };
  assert.match(becameText(b), /^Sanco Industries Limited’s shares last traded on 4 June 2026: a rescue plan/);
  assert.ok(!/merg/i.test(becameText(b) + heldText(b)));
});
