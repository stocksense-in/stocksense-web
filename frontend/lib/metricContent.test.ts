// node --test lib/metricContent.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fixedScale, fixedScaleSentence, METRIC_CONTENT, METRIC_KEYS, metricFromHash, metricValue, rangeText } from './metricContent.ts';

test('all six metrics have a question, a name and a one-line meaning', () => {
  assert.deepEqual([...METRIC_KEYS].sort(), Object.keys(METRIC_CONTENT).sort());
  assert.equal(METRIC_KEYS.length, 6);
  for (const k of METRIC_KEYS) {
    const c = METRIC_CONTENT[k];
    assert.match(c.question, /\?$/, k);
    assert.ok(c.name && c.meaning.endsWith('.') && c.why && c.risks.length >= 2, k);
  }
});

test('an address opens a metric; anything else opens none', () => {
  assert.equal(metricFromHash('#roe'), 'roe');
  assert.equal(metricFromHash(''), null);
  assert.equal(metricFromHash('#ghost'), null);
});

test('figures and ranges carry the right unit', () => {
  assert.equal(metricValue('roe', 31.94), '31.9%');
  assert.equal(metricValue('de', 0.443), '0.44');
  assert.equal(metricValue('pe', 20.53), '20.5');
  assert.equal(rangeText('0.0–0.4'), '0–0.4');
  assert.equal(rangeText('10.0–20%'), '10.0–20%');
  assert.equal(rangeText('5–20%'), '5–20%');
});

test('the fixed lines are read from the API’s text, or left out', () => {
  const roe = 'Strong: 15% or more · Fair: 7–15% · Weak: below 7%';
  assert.deepEqual(fixedScale(roe), { strong: '15% or more', fair: '7–15%', weak: 'below 7%' });
  assert.equal(fixedScaleSentence(roe, 'The same for every kind of business.'), 'Our pages call 15% or more strong, and below 7% weak. The same for every kind of business.');
  assert.equal(fixedScaleSentence('Strong: 14 or less · Fair: 14–38 · Weak: above 38'), 'Our pages call 14 or less strong, and above 38 weak.');
  assert.equal(fixedScaleSentence(null), null);
  assert.equal(fixedScale('10 or more'), null);
});
