// node --test lib/courseLang.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { figures, fill, hindiNotReady, hindiOn, hindiChecked, parseLang, partsOf, problems, sourceHash, type HindiLesson, type LessonText } from './courseLang.ts';

const english: LessonText = {
  title: 'Two accounts', takeaway: 'Keep ₹1.25 lakh.', body: ['It rose 10% in 2 years.'], charges: ['Tax: 0.1% of it.'], tryIt: 'Look', links: ['More'],
  quiz: [{ q: 'How many?', options: [{ text: 'Four' }, { text: 'Five', correct: true }], why: 'Because.' }],
};
const hindi: LessonText = {
  title: 'दो खाते', takeaway: '₹1.25 लाख रखें।', body: ['वह दो साल में 10% बढ़ा।'], charges: ['टैक्स: उसका 0.1%।'], tryIt: 'देखें', links: ['और'],
  quiz: [{ q: 'कितने?', options: [{ text: 'चार' }, { text: 'पाँच', correct: true }], why: 'क्योंकि।' }],
};

test('a public build shows Hindi only when it is checked; development always does', () => {
  assert.equal(hindiOn(undefined, 'production'), false);
  assert.equal(hindiOn('yes', 'production'), false);
  assert.equal(hindiOn('checked', 'production'), true);
  assert.equal(hindiOn(undefined, 'development'), true);
  assert.equal(hindiChecked(undefined), false);
});

test('only a language we have is read back from the browser', () => {
  assert.deepEqual(['en', 'hi', 'ta', '', null].map(parseLang), ['en', 'hi', null, null, null]);
});

test('figures agree across the two languages, whether written in digits or words', () => {
  assert.deepEqual(figures('₹1,00,000 at 10%, six times, ₹1.25 lakh'), figures('10% पर ₹1,00,000, छह गुना, ₹1.25 लाख'));
  assert.deepEqual(figures('2.5–3% in 2022–23'), figures('2022–23 में 2.5–3%'));
  assert.notDeepEqual(figures('₹5 lakh'), figures('₹5'));
  assert.notDeepEqual(figures('20%'), figures('20'));
  assert.deepEqual(figures('a quarter, half, both'), figures('एक चौथाई, आधा, दोनों'));
});

test('a faithful translation has no problems', () => assert.deepEqual(problems(english, hindi), []));

test('a missing or extra part, another right answer and a stray figure are all found', () => {
  const q = hindi.quiz[0];
  const found = (h: Partial<LessonText>) => problems(english, { ...hindi, ...h }).join('; ');
  assert.match(found({ body: [] }), /Paragraph 1 is missing/);
  assert.match(found({ body: [...hindi.body, 'और'] }), /Paragraph 2 is only in Hindi/);
  assert.match(found({ takeaway: ' ' }), /In short is empty/);
  assert.match(found({ charges: undefined }), /Charge 1 is missing/);
  assert.match(found({ links: [] }), /Link 1 is missing/);
  assert.match(found({ quiz: [] }), /Question 1 is missing/);
  assert.match(found({ quiz: [{ ...q, options: [...q.options, { text: 'और' }] }] }), /Answer 1c is only in Hindi/);
  assert.match(found({ quiz: [{ ...q, options: [q.options[0]] }] }), /Answer 1b is missing/);
  assert.match(found({ quiz: [{ ...q, options: [{ text: 'चार', correct: true }, { text: 'पाँच' }] }] }), /Answer 1a is marked right in Hindi only; Answer 1b is the right answer in English only/);
  assert.match(found({ body: ['वह दो साल में बढ़ा।'] }), /Paragraph 1 has other figures: 10% 2 in English, 2 in Hindi/);
  assert.match(found({ takeaway: '₹1.25 लाख रखें, 3 साल।' }), /In short has other figures/);
});

test('the hash follows the words and the right answer, and not the charge rates', () => {
  const hash = sourceHash(english), q = english.quiz[0];
  assert.equal(sourceHash(structuredClone(english)), hash);
  assert.notEqual(sourceHash({ ...english, body: ['It rose 10% in 3 years.'] }), hash);
  assert.notEqual(sourceHash({ ...english, quiz: [{ ...q, options: [{ text: 'Four', correct: true }, { text: 'Five' }] }] }), hash);
  assert.notEqual(sourceHash({ ...english, charges: ['Levy: 0.1% of it.'] }), hash);
  assert.equal(sourceHash({ ...english, charges: ['Tax: 0.2% of it.'] }), hash);
});

test('it is ready only when every lesson is translated from the English of today', () => {
  const { charges, ...rest } = hindi;
  const done: HindiLesson = { ...rest, source: sourceHash(english) };
  assert.equal(hindiNotReady([{ id: 'x', english, then: english, hindi: done, charges }]), null);
  assert.match(hindiNotReady([{ id: 'x', english, then: english }])!, /x: not translated/);
  assert.match(hindiNotReady([{ id: 'x', english, then: english, hindi: { ...done, source: 'old' }, charges }])!, /x: the English has changed/);
  assert.match(hindiNotReady([{ id: 'x', english, then: english, hindi: done }])!, /Charge 1 is missing/);
});

test('names in braces are filled, and unknown ones left to be seen', () => {
  assert.equal(fill('{n} of {total}', { n: 2, total: 9 }), '2 of 9');
  assert.equal(fill('{n} of {total}', { n: 2 }), '2 of {total}');
});

test('the parts of a lesson are named in reading order', () => {
  assert.deepEqual(partsOf(english).map(p => p.what), ['Title', 'In short', 'Paragraph 1', 'Charge 1', 'Try it', 'Link 1', 'Question 1', 'Answer 1a', 'Answer 1b', 'Reason 1']);
});
