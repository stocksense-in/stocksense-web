// node --test lib/spot.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  alike, cell, clear, compare, emptySaved, ended, ENDING, forward, leave, luck, marked, moneyLines, near, nextRound, open, outOf, parseSaved, readRounds, ROWS, SIGN,
  SIGNS, signsIn, sum, toggle, usual, worth, worthText, type Round, type SpotDoc, type Year,
} from './spot.ts';

const doc = JSON.parse(readFileSync(new URL('./data/spotTheTrouble.json', import.meta.url), 'utf8')) as SpotDoc;
const year = (more: Partial<Year> = {}): Year => ({ to: '2015-03-31', sales: 400, other: 4, one_off: 0, interest: 16, depreciation: 20, before_tax: 48, net: 32, pledged: 0, ...more });
const last = (more: Partial<Year>) => [year(), year(), year(more)];
const byName = (part: string) => doc.rounds.find(r => r.reveal.name.includes(part))!;

test('each sign at its line, as in the backend', () => {
  assert.deepEqual(signsIn(last({})), []);
  assert.deepEqual(signsIn(last({ net: -0.1 })), ['loss']);
  assert.deepEqual(signsIn(last({ interest: 96 })), []);
  assert.deepEqual(signsIn(last({ interest: 97 })), ['interest']);
  assert.deepEqual(signsIn(last({ before_tax: -21, net: -21 })), ['loss', 'interest', 'cash']);
  assert.deepEqual(signsIn(last({ sales: 360 })), ['sales']);
  assert.deepEqual(signsIn(last({ sales: 361 })), []);
  assert.deepEqual(signsIn(last({ other: 24 })), ['oneoff']);
  assert.deepEqual(signsIn(last({ one_off: -200, before_tax: -152, net: -152 })), ['loss']);
  assert.deepEqual([signsIn(last({ pledged: 49.9 })), signsIn(last({ pledged: 50 })), signsIn(last({ pledged: null }))], [[], ['pledge'], []]);
});

test('every real round shows the signs the backend found in it', () => {
  assert.equal(doc.rounds.length, 13);
  for (const r of doc.rounds) assert.deepEqual(signsIn(r.years), r.signs, r.reveal.name);
});

test('every sign has one row to mark', () => {
  assert.deepEqual(ROWS.flatMap(r => r.sign ?? []).sort(), [...SIGNS].sort());
});

/** All a reader can see or read out before the name. */
function beforeTheName(r: Round): string {
  const words = [r.does, ...ROWS.flatMap(x => [x.label, x.note, ...r.years.map(x.value)]), ...SIGNS.map(s => `${sum(s, r.years)} ${SIGN[s].name} ${SIGN[s].means}`)];
  for (const picks of [[], [...SIGNS], [SIGNS[0]]]) words.push(compare(r, picks).line);
  return words.join('\n');
}

test('nothing before the reveal gives away the name or the ending', () => {
  for (const r of doc.rounds) {
    const text = beforeTheName(r);
    assert.doesNotMatch(text, /tribunal|insolven|liquidat|delist|bankrupt|survive|came through|ended in|became/i, r.id);
    assert.doesNotMatch(text, /201[6-9]|202\d/, r.id);
    for (const word of `${r.reveal.name} ${r.reveal.then ?? ''}`.match(/[A-Za-z]{4,}/g) ?? []) assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(text), `${r.id}: ${word}`);
    assert.match(r.id, /^c\d+$/);
  }
});

test('the order of the rounds doesn’t give a pattern away', () => {
  const groups = doc.rounds.map(r => r.reveal.group);
  assert.ok(groups.slice(1).filter((g, i) => g !== groups[i]).length >= 6, groups.join(' '));
});

test('nothing is NaN, undefined or empty, and nothing tips a share', () => {
  const all = doc.rounds.flatMap(r => [beforeTheName(r), usual(doc, r), luck(doc, r), ended(doc, r), r.reveal.after, ...r.reveal.events.map(e => e.text), ...moneyLines(doc, r).map(m => `${m.label} ${m.value}`)]);
  for (const t of [...all, ...worthText(doc), ...Object.values(ENDING).map(e => e.title)]) {
    assert.doesNotMatch(t, /NaN|undefined|null|Infinity|--|−−|−₹−/);
    assert.doesNotMatch(t, /\b(best|recommended|top pick|should buy|buy this|fraud|scam|cheat|predicts?)\b/i);
    assert.ok(t.trim().length > 5);
  }
});

test('the arithmetic is said as it is', () => {
  assert.equal(sum('sales', byName('Reliance Naval').years), 'From ₹2,267 crore to ₹824 crore: down 64%.');
  assert.equal(sum('interest', byName('Reliance Naval').years), 'It lost ₹7.4 crore before any interest, and owed ₹453 crore of interest on top.');
  assert.equal(sum('interest', byName('Sunil').years), 'It earned ₹134 crore and owed ₹78 crore of interest: 1.7 times.');
  assert.equal(sum('oneoff', byName('NCC').years), '₹91 crore of a profit before tax of ₹90 crore: all of it.');
  assert.equal(sum('pledge', byName('Reliance Naval').years), '99% of the promoters’ shares were pledged.');
  assert.equal(sum('pledge', byName('Gujarat NRE').years), '100% of the promoters’ shares were pledged.');
  assert.match(sum('cash', byName('Orbit').years), /^A loss of ₹20 crore .* ₹4\.5 crore .*: ₹16 crore short\.$/);
  // Rounding never carries a figure over a line it didn't cross.
  assert.match(sum('interest', last({ interest: 96.9 })), /1\.4 times/);
  assert.deepEqual([cell(-0.02), cell(-369), cell(7.3), cell(18044.2), cell(null)], ['0', '−369', '7.3', '18,044', '–']);
});

test('marks are read fairly: seen, missed, and near our line', () => {
  const r = byName('GOL');
  assert.deepEqual(compare(r, ['pledge']).rows, [{ sign: 'pledge', state: 'near' }]);  // 48% pledged
  assert.deepEqual(compare(r, ['sales']).rows, [{ sign: 'sales', state: 'inside' }]);
  assert.match(compare(r, []).line, /none of the six signs is here/);
  const j = byName('Jet');
  const c = compare(j, ['loss', 'sales']);
  assert.deepEqual(c.rows.map(x => x.state), ['both', 'missed', 'missed', 'inside']);
  assert.equal(c.line, '3 signs are here. You marked 1 of them.');
  assert.deepEqual(c.quiet, ['oneoff', 'pledge']);
  assert.equal(near('pledge', j.years), false);
  assert.match(compare(j, ['loss', 'interest', 'cash']).line, /all of them/);
  assert.equal(marked(j, ['loss', 'sales']), 'It showed 3 signs, and you marked 1.');
  assert.equal(marked(j, ['sales']), 'It showed 3 signs, and you marked none of them.');
  assert.equal(marked(r, ['pledge']), 'It showed none of the six signs, and you marked 1 line.');
});

test('one ending is always set beside all companies with as many signs', () => {
  assert.equal(outOf(50, 212), '50 of 212, about 1 in 4');
  assert.equal(outOf(0, 30), 'none of 30');
  for (const r of doc.rounds) {
    const a = alike(doc, r);
    assert.equal(a.signs, Math.min(r.signs.length, 3));
    assert.ok(usual(doc, r).includes(String(a.trouble)), r.reveal.name);
    assert.equal(moneyLines(doc, r).length, 3);
  }
  for (const r of doc.rounds) {
    // "Better than most" is only said of a company that ended above the middle one like it.
    if (/better than most|did less well/.test(luck(doc, r))) assert.ok(r.reveal.money.share > alike(doc, r).middle! * doc.amount, r.reveal.name);
    if (!r.reveal.events.length) assert.ok(r.reveal.symbol && r.reveal.group === 'ordinary', r.reveal.name);  // the page says that it still trades
  }
  assert.match(luck(doc, byName('NCC')), /good outcome, not proof of a good decision/);
  assert.equal(ended(doc, byName('Orbit')), '₹10,000 became nothing');
});

test('a sign that doesn’t separate the two is called that', () => {
  assert.deepEqual(worth(doc.rates).filter(w => !w.tells).map(w => w.sign), ['oneoff']);
  const said = worthText(doc).join(' ');
  assert.match(said, /didn’t tell them apart: one-off profit/);
  assert.match(said, /aren’t signs of price/);
});

test('marks settle before the signs are told, and a round counts once the name is shown', () => {
  let s = open(emptySaved(), 'c1');
  s = toggle(toggle(toggle(s, 'pledge'), 'loss'), 'pledge');
  assert.deepEqual(s.now?.picks, ['loss']);
  assert.deepEqual(clear(s).now?.picks, []);
  s = forward(s);
  assert.deepEqual([s.now?.step, toggle(s, 'cash').now?.picks, s.read], ['signs', ['loss'], {}]);
  s = forward(s);
  assert.deepEqual([s.now?.step, s.read], ['reveal', { c1: ['loss'] }]);
  assert.equal(nextRound(doc, s)?.id, 'c2');
  assert.deepEqual(readRounds(doc, s).map(r => r.id), ['c1']);
  assert.equal(open(leave(s), 'c1').now?.step, 'reveal');  // read before: it opens at the ending, with the old marks
  const all = { ...emptySaved(), read: Object.fromEntries(doc.rounds.map(r => [r.id, []])) };
  assert.equal(nextRound(doc, all), null);
});

test('what was saved comes back, and damage is dropped', () => {
  const s = forward(toggle(open(emptySaved(), 'c3'), 'interest'));
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  for (const bad of ['', '{', 'null', '7', '{"read":4,"now":{"id":"c1"}}', '{"now":{"id":"../x","step":"read"}}']) assert.deepEqual(parseSaved(bad), emptySaved(), bad);
  assert.deepEqual(parseSaved('{"read":{"c2":["loss","nonsense"],"x":[]}}').read, { c2: ['loss'] });
});
