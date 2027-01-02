import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marginShown, noPe } from './pe.ts';

test('a missing P/E says why it is missing', () => {
  assert.equal(noPe({ pe_from: 'loss' }), 'No profit to compare');
  assert.equal(noPe({ pe_from: 'unclear' }), 'Figures disagree');
  assert.equal(noPe({ pe_from: null }), 'Not reported');
  assert.equal(noPe({ pe_from: null, margin: -12 }), 'No profit to compare');
  assert.equal(noPe({}), 'No profit to compare'); // an older API
});

test('a loss larger than the sales is said, not printed as a number nobody can use', () => {
  const show = (v: number) => `${v}%`;
  assert.equal(marginShown(-255107.7, show), 'Lost more than it sold');
  assert.equal(marginShown(-40, show), '-40%');
  assert.equal(marginShown(12, show), '12%');
});
