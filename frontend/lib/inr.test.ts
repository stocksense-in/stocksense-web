// node --test lib/inr.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupIndian, inWords, ordinal, parseAmount } from './inr.ts';

test('reads amounts the way people type them', () => {
  assert.equal(parseAmount('₹1,50,000'), 150000);
  assert.equal(parseAmount('1.5 lakh'), 150000);
  assert.equal(parseAmount('2cr'), 20000000);
  assert.equal(parseAmount('10k'), 10000);
  assert.equal(parseAmount(' 500.50 '), 500.5);
  for (const bad of ['', 'abc', '-5', '1.2.3', '5 apples']) assert.equal(parseAmount(bad), null, bad);
});

test('writes them back in Indian groups and in words', () => {
  assert.equal(groupIndian(150000), '1,50,000');
  assert.equal(inWords(150000), '1.5 lakh');
  assert.equal(inWords(25000000), '2.5 crore');
  assert.equal(inWords(12000), '12 thousand');
  assert.equal(inWords(900), '');
});

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});
