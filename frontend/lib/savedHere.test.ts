import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STORED } from './legal.ts';
import { deleteSaved } from './savedHere.ts';

/** As a browser's own: the places of the rest move up when one is removed. */
function storage(names: string[]) {
  const kept = [...names];
  return { kept, get length() { return kept.length; }, key: (i: number) => kept[i] ?? null, removeItem: (n: string) => { kept.splice(kept.indexOf(n), 1); } };
}

test('everything the policy lists is deleted, and what an older version saved', () => {
  const s = storage([...STORED.map(x => x.key), 'stocksense.gone-since']);
  deleteSaved(s);
  assert.deepEqual(s.kept, []);
});

test('what another site on the same address saved is left alone', () => {
  const s = storage(['other', 'stocksense.goals', 'stocksense-like']);
  deleteSaved(s);
  assert.deepEqual(s.kept, ['other', 'stocksense-like']);
});
