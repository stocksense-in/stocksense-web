// node --test lib/business.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { covers, exportsWords, gaps, internalNote, listed, mainPart, shareShown } from './business.ts';

const split = (parts: [string, number][], more = {}) => ({ by: 'business', group: true, to: '2026-03-31', internal: null, source: 's', date: null, link: null, parts: parts.map(([name, share]) => ({ name, share })), ...more }) as never;

test('the biggest part is named, and never the leftovers', () => {
  assert.equal(mainPart(split([['Cigarettes', 40.8], ['Agri Business', 20.9]])), 'No single part brings half. The largest is Cigarettes, 41%.');
  assert.equal(mainPart(split([['Generation', 90.1], ['Others', 9.9]])), 'Nearly all of it comes from one place: Generation, 90%.');
  assert.equal(mainPart(split([['Wires', 62], ['EPC', 38]])), 'Over half comes from Wires: 62%.');
  assert.equal(mainPart(split([['Oil', 50.4], ['Retail', 49.6]])), 'About half comes from Oil: 50%.');
  assert.equal(mainPart(split([['Others', 100]])), '');
  assert.equal(mainPart(split([['Manufacture of '.repeat(5), 65.7], ['Projects', 34.3]])), 'One part brings 66% of it.');
});

test('small shares aren’t rounded to nothing', () => {
  assert.deepEqual([0, 0.02, 0.9, 1.4, 99.6].map(shareShown), ['0%', 'under 1%', 'under 1%', '1%', '100%']);
});

test('the figures say what they cover', () => {
  assert.equal(covers(split([])), 'Shares of sales in the year to March 2026, for the company and those it controls.');
  assert.equal(covers(split([], { group: false })), 'Shares of sales in the year to March 2026.');
  assert.match(covers(split([], { to: null })), /annual report/);
  assert.equal(internalNote(split([])), null);
  assert.match(internalNote(split([], { internal: 10.3 }))!, /10% of the total/);
});

test('exports', () => {
  assert.equal(exportsWords(0), 'None of its sales is exported.');
  assert.equal(exportsWords(0.02), 'Under 1% of its sales is exported.');
  assert.equal(exportsWords(19.38), '19% of its sales is exported.');
  // Beside a split of the whole group's sales the figure is another company's, so to speak (Tata Motors)
  assert.equal(exportsWords(0.4, true), 'Under 1% of what the Indian company itself sells is exported. What the companies it controls sell abroad isn’t in this.');
});

test('what is missing is said', () => {
  assert.equal(gaps(null).length, 4);
  const b = { about: null, sales: null, only: { name: 'Steel' }, customers: null, exports: null, risks: [] } as never;
  assert.equal(listed(gaps(b)), 'what it does in one plain sentence, who buys or what could hurt it');
  assert.equal(listed(['who buys']), 'who buys');
});
