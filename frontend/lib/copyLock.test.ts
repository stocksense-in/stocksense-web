import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLocked, lock, ROUNDS, unlock } from './copyLock.ts';

test('what a password locks, only that password opens, in any script and however it was typed', async () => {
  const text = '{"note":"₹1,00,000 for घर 🏠"}';
  const l = await lock(text, 'café पासवर्ड');
  assert.ok(isLocked(JSON.parse(JSON.stringify(l))));
  assert.ok(!JSON.stringify(l).includes('note'));
  assert.equal(await unlock(l, 'cafe\u0301 पासवर्ड'), text); // the same letters from another keyboard
  assert.equal(await unlock(l, 'cafe पासवर्ड'), null);
  assert.equal(await unlock(l, ''), null);
});

test('a changed file doesn’t open, and two copies with one password share nothing', async () => {
  const a = await lock('same', 'long enough'), b = await lock('same', 'long enough');
  assert.ok(a.salt !== b.salt && a.iv !== b.iv && a.data !== b.data);
  const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
  for (const k of ['salt', 'iv', 'data'] as const) assert.equal(await unlock({ ...a, [k]: flip(a[k]) }, 'long enough'), null, k);
});

test('a locked part that asks for endless work, or isn’t one, is refused before any work is done', () => {
  const good = { by: 'PBKDF2-SHA256/AES-256-GCM', rounds: ROUNDS, salt: 'A'.repeat(22) + '==', iv: 'A'.repeat(16), data: 'AAAA' };
  assert.ok(isLocked(good));
  const bad = [null, 'x', [], {}, { ...good, rounds: 1e9 }, { ...good, rounds: 1 }, { ...good, rounds: 6e5 + 0.5 }, { ...good, rounds: '600000' }, { ...good, by: 'none' }, { ...good, salt: '' }, { ...good, iv: 'A'.repeat(20) },
    { ...good, data: '<b>' }, { ...good, data: 'AAA' }, { ...good, more: 1 }];
  for (const x of bad) assert.ok(!isLocked(x), JSON.stringify(x));
});
