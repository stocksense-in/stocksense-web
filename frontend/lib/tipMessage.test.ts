import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, findShares } from './findShare.ts';
import { FINAL, FRESH, LAST, LATER, TUNED, UNSEEN, type Sample } from './fixtures/tipSamples.ts';
import { ASKS, CLAIMS, fromMessage, signs } from './tipCheck.ts';
import { MOST, plain, readMessage, targetFor } from './tipMessage.ts';

const names = JSON.parse(readFileSync(new URL('./fixtures/names.json', import.meta.url), 'utf8'));
const index = buildIndex({ names, was: { ZOMATO: 'ETERNAL' }, sme: [] });
const ALL: Sample[] = [...TUNED, ...UNSEEN, ...LATER, ...FRESH, ...LAST, ...FINAL];
/** Read wrongly today, and known: what it misses and what it sees that isn't there. */
const WRONG: Record<string, { missed?: string[]; extra?: string[] }> = { f17: { missed: ['target'] }, f20: { extra: ['hurry'] }, z2: { extra: ['hurry'] } };

const read = (text: string) => {
  const p = plain(text), shares = findShares(p, index);
  return readMessage(p, shares.sure.length + shares.ask.length > 0);
};

test('every sample is read as written down, but for the ones known to be read wrongly', () => {
  assert.ok(ALL.length >= 40 && ALL.filter(s => s.honest).length >= 30);
  assert.equal(new Set(ALL.map(s => s.id)).size, ALL.length);
  for (const s of ALL) {
    const got = Object.keys(read(s.text).found), { missed = [], extra = [] } = WRONG[s.id] ?? {};
    assert.deepEqual(got.sort(), [...s.found.filter(f => !missed.includes(f)), ...extra].sort(), s.id);
  }
});

test('targets, times and gains are read with them', () => {
  for (const s of ALL) {
    const r = read(s.text);
    if (s.target !== undefined) assert.equal(r.targets[0]?.price, s.target, s.id);
    if (s.period) assert.equal(r.period, s.period, s.id);
    if (s.gain !== undefined) assert.equal(r.gain?.pct, s.gain, s.id);
  }
});

test('the quotes are the message’s own words', () => {
  const flat = (t: string) => t.replace(/\s+/g, ' ');
  for (const s of ALL) for (const [id, quotes] of Object.entries(read(s.text).found)) {
    assert.ok(quotes.length >= 1 && quotes.length <= 2, `${s.id} ${id}`);
    for (const q of quotes) assert.ok(q.text && flat(s.text).includes(q.text.replace(/^… | …$/g, '')), `${s.id} ${id}: ${q.text}`);
  }
});

test('a warning, a refusal and everyday words are not signs', () => {
  const none = ['Beware of guaranteed returns and sure shot tips.', 'Don’t share your OTP with anyone.', 'No one can guarantee returns in shares.', 'Send me ₹500 for the pizza', 'Hurry, the bus leaves today!', 'Join the family group for photos', 'ओटीपी किसी को मत बताना'];
  for (const t of none) assert.deepEqual(Object.keys(readMessage(t).found), [], t);
  assert.ok(readMessage('No risk at all in this stock').found.sure, '“no risk” is a promise');
});

test('bold letters, spaced letters, Hindi digits, emoji and hidden characters are read', () => {
  assert.ok(readMessage('𝗚𝘂𝗮𝗿𝗮𝗻𝘁𝗲𝗲𝗱 profit').found.sure);
  assert.ok(readMessage('G U A R A N T E E D profit').found.sure);
  assert.ok(readMessage('gua\u200branteed 🚀 profit').found.sure);
  assert.equal(readMessage('शेयर का टारगेट ४५०').targets[0]?.price, 450);
  assert.equal(readMessage('🎯 1,250').targets[0]?.price, 1250);
});

test('a registration number is given as written, and never judged', () => {
  const r = readMessage('We are SEBI registered, INH000012345. Call us.');
  assert.equal(r.number, 'INH000012345');
  const said = signs(fromMessage(r, null)).find(s => s.id === 'sebi')!;
  assert.match(said.text, /can’t tell you whether a number is real/);
  assert.doesNotMatch(said.text, /\b(?:fake|invalid|is genuine|is valid)\b/i);
});

test('a target goes with the company it was written for', () => {
  const text = 'Buy Tata Steel target 200. Buy Wipro target 300', p = plain(text), found = findShares(p, index).sure, r = readMessage(p, true);
  const of = (s: string) => { const me = found.find(f => f.share.symbol === s)!; return targetFor(r, me.from, found.filter(f => f !== me).map(f => f.from)); };
  assert.equal(of('TATASTEEL'), 200);
  assert.equal(of('WIPRO'), 300);
});

test('the price a message gives for now is read apart from its target, and times and percentages aren’t prices', () => {
  const now = (s: string) => read(s).now.map(x => x.price);
  assert.deepEqual(now('KPI Green now at 480, target 900 in 3 months'), [480]);
  assert.deepEqual(now('Buy INFY CMP 1,085 TGT 1400'), [1085]);
  assert.deepEqual(now('Buy TATASTEEL at 150. Buy WIPRO @ Rs 245.50'), [150, 245.5]);
  for (const s of ['Market opens now at 9:15', 'Join now at 5 pm', 'Buy at 20% discount', 'available at 5 lakh', 'Buy before it closes at 3', 'Target 900', 'Don’t buy at 480']) assert.deepEqual(now(s), [], s);
});

test('someone who works there is a claim of inside news, but only when a share is spoken of', () => {
  assert.ok(read('Buy KPI Green now. Big order coming, my friend works there').found.inside);
  assert.ok(read('INFY share lelo, mera dost wahan kaam karta hai').found.inside);
  assert.ok(!read('Try the new cafe, my friend works there').found.inside);
});

test('empty, useless and endless messages are read without an error, and in good time', () => {
  for (const t of ['', ' ', '\n\n', '🚀🚀🚀', '👍', '.', '?!', '0', 'ok', 'a', '\ud83d', '\u202e\u200f', '<script>alert(1)</script>', '((((', '%%%', '\\', 'null']) {
    const r = read(t);
    assert.deepEqual([Object.keys(r.found), r.targets, r.gain, r.number, r.cut], [[], [], null, null, false], JSON.stringify(t));
  }
  const long = [ALL.map(s => s.text).join('\n').repeat(5), 'a'.repeat(100_000), '9'.repeat(100_000), '9,'.repeat(50_000), 'Zq'.repeat(50_000), '1 '.repeat(50_000), '5% daily '.repeat(12_000), 'पैसा डबल '.repeat(12_000), 'a@'.repeat(50_000), '🚀'.repeat(50_000), '\n'.repeat(100_000), 'share your '.repeat(9_000)];
  for (const t of long) {
    const began = performance.now(), r = read(t);
    assert.ok(r.cut, t.slice(0, 20));
    assert.ok(performance.now() - began < 3_000, `${t.slice(0, 20)}: ${performance.now() - began} ms`);
  }
  assert.ok(!read('x '.repeat(MOST / 2)).cut);
});

test('what is read becomes answers the form knows', () => {
  const claims = CLAIMS.map(c => c.id), asks = ASKS.map(a => a.id);
  for (const s of ALL) {
    const r = read(s.text), tip = fromMessage(r, r.targets[0]?.price ?? null);
    assert.equal(tip.claims.length + tip.asks.length, Object.keys(r.found).length, s.id);
    assert.ok(tip.claims.every(c => claims.includes(c)) && tip.asks.every(a => asks.includes(a)));
  }
});

test('no message is called safe and nobody is called a fraudster', () => {
  const page = ['tip/Answers.tsx', 'tip/Paste.tsx', 'TipPage.tsx'].map(f => readFileSync(new URL(`../components/next/pages/${f}`, import.meta.url), 'utf8')).join('\n');
  const texts = [page, ...ALL.flatMap(s => signs(fromMessage(read(s.text), null)).map(x => `${x.title} ${x.text}`))];
  for (const t of texts) {
    assert.doesNotMatch(t, /\b(?:is|looks|seems|appears|probably) (?:safe|genuine|fine|legitimate|trustworthy)\b/i);
    assert.doesNotMatch(t, /\b(?:sender|group|person|they|he|she|this|it) (?:is|are) (?:a |an )?(?:fraud|scam|fraudster|scammer|cheat|crook)/i);
  }
  assert.match(page, /That doesn’t make it safe/);
});
