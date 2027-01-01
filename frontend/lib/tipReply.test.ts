// node --test lib/tipReply.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT, DESI, DESI_NEW } from './fixtures/tipSamplesHindi.ts';
import * as samples from './fixtures/tipSamples.ts';
import { ASKS, CLAIMS, fromMessage, statedPrice } from './tipCheck.ts';
import { readMessage } from './tipMessage.ts';
import { MOST_LINES, replyFor } from './tipReply.ts';

const facts = { name: null, on: '1 January 2027', price: null, noFiling: false };
const all = [...Object.values(samples).flat(), ...DESI, ...DESI_NEW, ...CHAT];

test('it gives the day, the share, the most serious things first, and no more than a few', () => {
  const text = replyFor({ claims: ['sure', 'hurry', 'target', 'gain'], asks: ['money', 'join'] }, { ...facts, name: 'Suzlon Energy' });
  const lines = text.split('\n');
  assert.equal(lines[0], 'I looked at this message about Suzlon Energy on 1 January 2027. What I noticed:');
  assert.match(lines[1], /money to be sent/);
  assert.match(lines[2], /sure return/);
  assert.equal(lines.filter(l => l.startsWith('•')).length, MOST_LINES + 1);
  assert.match(text, /already own the share\?/);
  assert.match(lines.at(-1)!, /not saying to buy or not to buy/);
});

test('what the message gets wrong comes first, as figures and not as blame', () => {
  const text = replyFor({ claims: ['news'], asks: [] }, { ...facts, price: statedPrice(480, 300, '1 December 2026'), noFiling: true });
  assert.match(text.split('\n')[1], /^• It puts the price at ₹480, but on 1 December 2026 it was ₹300\./);
  assert.match(text, /found none/);
  assert.match(replyFor({ claims: ['news'], asks: [] }, facts), /Where is the company’s own filing/);
});

test('every claim but those that say nothing by themselves has its line, and an empty message gets questions', () => {
  for (const id of [...CLAIMS, ...ASKS].map(x => x.id)) {
    const one = { claims: CLAIMS.some(c => c.id === id) ? [id] : [], asks: ASKS.some(a => a.id === id) ? [id] : [] } as Parameters<typeof replyFor>[0];
    const same = replyFor(one, facts) === replyFor({ claims: [], asks: [] }, facts);
    assert.equal(same, id === 'results' || id === 'join', id);
  }
  assert.match(replyFor({ claims: [], asks: [] }, facts), /How does the company earn its money/);
});

test('no answer tells anyone to buy or sell, blames a person, or repeats the message', () => {
  for (const s of all) {
    const text = replyFor(fromMessage(readMessage(s.text, true), null), facts);
    assert.doesNotMatch(text, /fraud|scam|fake|cheat|liar|\blie\b|crook|illegal|don’t buy|avoid|stay away|\byou should\b|safe\b/i, s.id);
    assert.doesNotMatch(text.replace('not saying to buy or not to buy', ''), /\b(?:buy|sell) (?:it|this|now)\b/i, s.id);
    assert.ok(text.length < 900, `${s.id}: ${text.length}`);
    assert.doesNotMatch(text, /[₹@]|https?:|\d{5}/, s.id); // a payment address or a number would travel on with it
  }
});

test('an ETF is called one, its gap comes first, and nobody asks what the company earns', () => {
  const text = replyFor({ claims: [], asks: [] }, { ...facts, name: 'MAFANG', etf: { gap: 'On 30 December 2026 its price was 37% above what it holds.' } });
  assert.match(text.split('\n')[1], /^• It is an ETF\. On 30 December 2026 its price was 37% above what it holds\.$/);
  assert.doesNotMatch(replyFor({ claims: [], asks: [] }, { ...facts, etf: { gap: null } }), /company/);
});
