import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noPe } from './pe.ts';

test('a missing P/E says why it is missing', () => {
  assert.equal(noPe({ pe_from: 'loss' }), 'No profit to compare');
  assert.equal(noPe({ pe_from: 'unclear' }), 'Figures disagree');
  assert.equal(noPe({ pe_from: null }), 'Not reported');
  assert.equal(noPe({ pe_from: null, margin: -12 }), 'No profit to compare');
  assert.equal(noPe({}), 'No profit to compare'); // an older API
});
