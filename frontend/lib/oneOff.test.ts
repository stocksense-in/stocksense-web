import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careful, gainName, withoutGain, withoutLine } from './oneOff.ts';

const gain = (figures: Record<string, { without: number[] | null; word: string | null }>) => ({ pe: 11.2, roe: 29, margin: 14.3, one_off_gain: { text: 'Its profit holds ₹60 crore of gains.', figures } });

test('what is left without the gain, at the least and at the most', () => {
  const s = gain({ pe: { without: [28.85, 16.24], word: 'fair' }, roe: { without: [11.29, 20.06], word: null }, margin: { without: [-7.1, -7.1], word: 'weak' } });
  assert.equal(withoutGain(s, 'pe'), '16.2 to 28.9');
  assert.equal(withoutGain(s, 'roe'), '11.3% to 20.1%');
  assert.equal(withoutGain(s, 'margin'), '−7.1%');
  assert.equal(withoutGain({}, 'pe'), null);
  assert.equal(withoutGain(gain({}), 'pe'), null);
});

test('a loss has no P/E, and an unknown stays unknown', () => {
  assert.equal(withoutGain(gain({ pe: { without: [0, 0], word: 'weak' } }), 'pe'), 'none, as the rest is a loss');
  assert.equal(withoutGain(gain({ pe: { without: [0, 18.15], word: null } }), 'pe'), '18.2 or more, or none');
  assert.equal(withoutGain(gain({ roe: { without: null, word: null } }), 'roe'), 'not known');
});

test('lists sort by the least that is left', () => {
  const s = gain({ pe: { without: [28.85, 16.24], word: 'fair' }, roe: { without: null, word: null } });
  assert.deepEqual([careful(s, 'pe'), careful(s, 'roe'), careful(s, 'margin')], [28.85, null, 14.3]);
  assert.equal(careful(gain({ pe: { without: [0, 0], word: 'weak' } }), 'pe'), null);
});

test('it is only called one-off when the company files it apart', () => {
  const s = gain({ roe: { without: [11.29, 20.06], word: null }, margin: { without: null, word: null } });
  const guess = { ...s, one_off_gain: { ...s.one_off_gain, filed: false } };
  assert.deepEqual([gainName(s), withoutLine(s, 'roe')], ['One-off gain', 'Without a one-off gain: 11.3% to 20.1%']);
  assert.deepEqual([gainName(guess), withoutLine(guess, 'roe')], ['May be one-off', 'Without what may be one-off: 11.3%']);
  assert.deepEqual([withoutLine(s, 'margin'), withoutLine(s, 'pe')], ['Some or most of it may not come again', null]);
});
