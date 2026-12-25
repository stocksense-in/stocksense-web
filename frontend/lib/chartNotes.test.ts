import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dividendMarks, dividendNote, quarterEnd, quarterNo, sinceDay, startNote, withGaps } from './chartNotes.ts';

const tv = { t: 200, ex_date: '2023-02-22', per_share: 67, pct: 21.8 };

test('a large dividend is marked and explained, with the change both ways', () => {
  assert.deepEqual(dividendMarks([{ t: 100 }, { t: 200 }], [tv]), [{ at: 1, label: '₹67 dividend, 22 Feb 2023' }]);
  const note = dividendNote([tv], 'past five years', -20.04, 1.7)!;
  assert.match(note, /^The mark is a dividend of ₹67 a share on 22 Feb 2023, 21\.8% of the price/);
  assert.match(note, /the price is down 20\.0%; with this dividend added, up 1\.7%\.$/);
});

test('several name the largest; none says nothing', () => {
  assert.match(dividendNote([{ ...tv, pct: 3.1, per_share: 9 }, tv], 'past year', 0.01, 25)!, /^The 2 marks are large dividends\. The largest was ₹67 .* is unchanged; with these dividends added, up 25\.0%\.$/);
  assert.equal(dividendNote([], 'past year', 1, null), null);
  assert.deepEqual(dividendMarks([{ t: 1 }], [tv]), []);
});

test('a missing year or quarter leaves a gap', () => {
  assert.deepEqual(withGaps([2022, 2024], y => y), [{ key: 2022, row: 2022 }, { key: 2023, row: null }, { key: 2024, row: 2024 }]);
  assert.deepEqual(withGaps([], y => y), []);
  const ends = ['2025-12-31', '2026-06-30'];
  assert.deepEqual(withGaps(ends, quarterNo).map(g => quarterEnd(g.key)), ['2025-12-31', '2026-03-31', '2026-06-30']);
});

test('a chart that has to start late says why', () => {
  assert.match(startNote('2021-08-05'), /^The chart starts on 5 Aug 2021\. .*no filing or price record that explains it/);
  assert.equal(sinceDay('2021-08-05'), 'since 5 Aug 2021');
});
