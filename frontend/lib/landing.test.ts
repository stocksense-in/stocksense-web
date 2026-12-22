import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LearnMetrics, StockOut } from './api.ts';
import { costOfProfit, marksWords, readExample, ruleEnd, ruleTicks, SAMPLE, whereItSits } from './landing.ts';

const row = (symbol: string, pe: number | null) => ({ symbol, pe }) as StockOut;
const guide = (p25: number | null = 14.99) => ({ metrics: [{ metric: 'pe', peers: { group: 'IT Services companies', p25, p75: 42.59 } }] }) as unknown as LearnMetrics;
const rows = [row('INFY', 14.63), row('TCS', 17.8), row('LOSS', null), row('NEG', -4), row('FAR', 270)];

test('the example reads one company against its group', () => {
  const e = readExample('Infosys', 'INFY', rows, guide())!;
  assert.deepEqual([e.pe, e.low, e.high, e.end, e.beyond], [14.63, 14.99, 42.59, 60, 1]);
  assert.deepEqual(e.marks, [14.63, 17.8]);
  assert.equal(marksWords(e), 'One of the largest IT Services companies (1 more is past 60)');
});

test('no example without a P/E, a range or an answer', () => {
  assert.equal(readExample('x', 'LOSS', rows, guide()), null);
  assert.equal(readExample('x', 'NEG', rows, guide()), null);
  assert.equal(readExample('x', 'GONE', rows, guide()), null);
  assert.equal(readExample('x', 'INFY', rows, guide(null)), null);
  assert.equal(readExample('x', 'INFY', rows, null), null);
  assert.equal(readExample('x', 'INFY', undefined, guide()), null);
});

test('the rule keeps one scale until a figure needs more', () => {
  assert.equal(ruleEnd(14, 43), 60);
  assert.equal(ruleEnd(61, 43), 80);
  assert.deepEqual(ruleTicks(60), [0, 10, 20, 30, 40, 50, 60]);
  assert.deepEqual(ruleTicks(80), [0, 20, 40, 60, 80]);
});

test('it says where the figure sits and never whether that is good', () => {
  const at = (pe: number) => whereItSits({ pe, low: 15, high: 43, group: 'IT Services companies' });
  assert.equal(at(14.6), 'That’s lower than most IT Services companies: the middle half are between 15 and 43.');
  assert.equal(at(20), 'That’s usual for IT Services companies: the middle half are between 15 and 43.');
  assert.equal(at(50), 'That’s higher than most IT Services companies: the middle half are between 15 and 43.');
  for (const pe of [5, 20, 80]) assert.doesNotMatch(at(pe), /cheap|expensive|good|bad|buy/i);
  assert.equal(costOfProfit(14.6), '₹14.60');
});

test('the made-up example has no company marks to explain', () => assert.equal(marksWords(SAMPLE), null));
