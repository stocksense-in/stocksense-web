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

test('the fixed scale is read from the API’s text, or left out', () => {
  const roe = 'Strong: 35% or more · Fair: 20–35% · Weak: below 20%';
  assert.deepEqual(fixedScale(roe), { strong: '35% or more', fair: '20–35%', weak: 'below 20%' });
  assert.equal(fixedScaleSentence(roe, true), 'Our score also asks: is it high on a fixed scale? 35% or more is.');
  assert.equal(fixedScaleSentence('Strong: 21 or less · Fair: 21–33 · Weak: above 33', false), 'Our score also asks: is it low on a fixed scale? 21 or less is.');
  assert.equal(fixedScaleSentence(null, true), null);
  assert.equal(fixedScale('10 or more'), null);
});
