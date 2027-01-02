// node --test lib/screens.test.ts  (Node 23.6+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sizeCheck } from './checklist.ts';
import { defaultProfile, type Profile, queries, RULES } from './profile.ts';
import {
  addScreen, cleanName, EMPTY, filterChips, filterCount, fromQuery, IDEAS, MAX_SCREENS, pageRange, parseScreens, pressSort,
  profileFilters, removeScreen, renameScreen, rowFigures, type SavedScreen, shownScreen, sizeOf, sortWords, toQuery, typedNumber,
} from './screens.ts';

const profile = (over: Partial<Profile> = {}): Profile => ({ ...defaultProfile(), ...over });
const fill = (p: Profile) => profileFilters(p, queries(p), RULES[p.risk]);

test('the default screen has an empty address', () => {
  assert.equal(toQuery({ filters: EMPTY, sort: 'score' }), '');
  assert.deepEqual(fromQuery(''), { filters: EMPTY, sort: 'score' });
});

test('a screen survives the round trip through its address', () => {
  const s = {
    filters: { ...EMPTY, sector: 'it', cap: 'mid' as const, min_score: '60', max_de: '0.5', red_flags: 'none' as const, pledges: 'rising' as const },
    sort: 'roe' as const, order: 'asc' as const,
  };
  const q = toQuery(s);
  assert.equal(q, 'sector=it&cap=mid&min_score=60&max_de=0.5&red_flags=none&pledges=rising&sort=roe&order=asc');
  assert.deepEqual(fromQuery(q), s);
  assert.deepEqual(fromQuery(`?${q}`), s);
});

test('an address keeps only values the screener understands', () => {
  const s = fromQuery('sector=<script>&cap=huge&min_score=abc&max_pe=%2025%20&insiders=selling&funds=buying&sort=price&order=up&x=1');
  assert.deepEqual(s, { filters: { ...EMPTY, max_pe: '25', funds: 'buying' }, sort: 'score' });
});

test('numbers are written the same way however they were typed', () => {
  assert.equal(toQuery({ filters: { ...EMPTY, min_roe: ' 15.0 ', max_pe: 'twenty' }, sort: 'score' }), 'min_roe=15');
});

test('names are trimmed, collapsed and capped', () => {
  assert.equal(cleanName('  Cheap   banks \n'), 'Cheap banks');
  assert.equal(cleanName('x'.repeat(60)).length, 40);
});

test('saving adds a screen, or replaces one of the same name', () => {
  let r = addScreen([], ' Quality IT ', 'sector=it&min_roe=18');
  assert.ok(r.ok);
  assert.deepEqual(r.list, [{ name: 'Quality IT', query: 'sector=it&min_roe=18' }]);
  r = addScreen(r.list, 'quality it', 'sector=it&min_roe=20&junk=1');
  assert.ok(r.ok);
  assert.deepEqual(r.list, [{ name: 'quality it', query: 'sector=it&min_roe=20' }]);
  assert.deepEqual(addScreen([], '   ', 'cap=large'), { ok: false, error: 'Give the screen a name.' });
});

test('no more than twenty screens, but a full list can still be updated', () => {
  const full: SavedScreen[] = Array.from({ length: MAX_SCREENS }, (_, i) => ({ name: `S${i}`, query: '' }));
  const r = addScreen(full, 'One more', 'cap=small');
  assert.equal(r.ok, false);
  const u = addScreen(full, 's3', 'cap=small');
  assert.ok(u.ok);
  assert.equal(u.list.length, MAX_SCREENS);
  assert.equal(u.list[3].query, 'cap=small');
});

test('rename keeps the screen and refuses a name already taken', () => {
  const list = [{ name: 'A', query: 'cap=large' }, { name: 'B', query: 'cap=mid' }];
  const r = renameScreen(list, 'a', 'Large only');
  assert.ok(r.ok);
  assert.deepEqual(r.list, [{ name: 'Large only', query: 'cap=large' }, { name: 'B', query: 'cap=mid' }]);
  assert.equal(renameScreen(list, 'A', 'b').ok, false);
  assert.ok(renameScreen(list, 'A', 'a ').ok); // a change of case is allowed
  assert.equal(renameScreen(list, 'C', 'D').ok, false);
  assert.equal(renameScreen(list, 'A', ' ').ok, false);
});

test('remove drops the named screen only', () => {
  const list = [{ name: 'A', query: '' }, { name: 'B', query: '' }];
  assert.deepEqual(removeScreen(list, 'a'), [{ name: 'B', query: '' }]);
  assert.deepEqual(removeScreen(list, 'Z'), list);
});

test('stored screens are read defensively', () => {
  assert.deepEqual(parseScreens(null), []);
  assert.deepEqual(parseScreens('not json'), []);
  assert.deepEqual(parseScreens('{"name":"A"}'), []);
  const raw = JSON.stringify([
    { name: ' A ', query: 'cap=large&bad=1' }, { name: 'a', query: 'cap=mid' }, { name: '', query: '' },
    { name: 'B' }, null, 'C', { name: 'D', query: 'min_score=70' },
  ]);
  assert.deepEqual(parseScreens(raw), [{ name: 'A', query: 'cap=large' }, { name: 'D', query: 'min_score=70' }]);
  const many = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ name: `S${i}`, query: '' })));
  assert.equal(parseScreens(many).length, MAX_SCREENS);
});

test('a conservative profile fills score, debt, size, red flags and pledges', () => {
  const { filters, notes } = fill(profile({ risk: 'conservative', sectors: ['it'] }));
  assert.deepEqual(filters, { ...EMPTY, sector: 'it', cap: 'large', min_score: '60', max_pe: '50', max_de: '0.5', red_flags: 'none', pledges: 'none', watch: 'none' });
  assert.deepEqual(notes, []);
});

test('the debt limit is skipped when the first sector is a lender', () => {
  const { filters, notes } = fill(profile({ risk: 'conservative', sectors: ['bank', 'it'] }));
  assert.equal(filters.sector, 'bank');
  assert.equal(filters.max_de, '');
  assert.equal(notes.length, 2); // two sectors named, and why debt is left open
});

test('with any sector the debt limit is left open, as the profile rules do', () => {
  const { filters, notes } = fill(profile({ risk: 'moderate' }));
  assert.deepEqual(filters, { ...EMPTY, min_score: '55', max_pe: '50', red_flags: 'none', pledges: 'none', watch: 'none' });
  assert.equal(notes.length, 2); // large and mid caps, and the debt limit
  assert.match(notes[0], /large and mid/);
});

test('an aggressive profile takes every size and allows pledges', () => {
  const { filters, notes } = fill(profile({ risk: 'aggressive', sectors: ['pharma'] }));
  assert.deepEqual(filters, { ...EMPTY, sector: 'pharma', min_score: '50', red_flags: 'none', watch: 'none' });
  assert.deepEqual(notes, []);
});

test('profile filters make a valid address', () => {
  const { filters } = fill(profile({ risk: 'conservative', sectors: ['it'] }));
  assert.equal(toQuery({ filters, sort: 'score' }), 'sector=it&cap=large&min_score=60&max_pe=50&max_de=0.5&red_flags=none&pledges=none&watch=none');
});

test('nothing chosen shows the largest companies, never everything by score', () => {
  for (const q of ['', '?', 'utm_source=x', 'page=2']) assert.deepEqual(shownScreen(q), { screen: { filters: EMPTY, sort: 'market_cap' }, chosen: false });
});

test('a classic link shows exactly the screen it names', () => {
  for (const q of ['max_pe=15&min_roe=12', 'insiders=buying&red_flags=none', 'sort=roe&order=asc', 'sort=score', 'order=asc']) {
    assert.deepEqual(shownScreen(q), { screen: fromQuery(q), chosen: true });
  }
});

test('every idea can be shared, and leaves out red flags where people can see it', () => {
  for (const i of IDEAS) {
    assert.deepEqual(fromQuery(toQuery(i.screen)), i.screen);
    assert.equal(i.screen.filters.red_flags, 'none');
    assert.equal(i.screen.filters.watch, 'none'); // 43 of the 560 under the score's idea were on NSE's watch lists
    if (i.screen.filters.cap) assert.match(i.hint, /large companies|lakh crore|under ₹30,000 crore/i);
    if (i.screen.filters.cap === 'small') assert.match(i.hint, /hard to sell/);
    assert.doesNotMatch(i.label, /\ball\b/i); // a score is an average: it can't promise every number
  }
});

test('filters read as words, in the order of the link', () => {
  const f = { ...EMPTY, sector: 'it', min_roe: '18', max_de: '0.5', pledges: 'rising' as const };
  assert.deepEqual(filterChips(f, () => 'IT Services').map(c => c.label), ['IT Services', 'ROE 18% or more', 'Debt 0.5 or less', 'Pledges rising']);
  assert.equal(filterCount(f), 4);
  assert.deepEqual(filterChips(EMPTY, String), []);
});

test('typed numbers accept a percent sign and refuse what the filter cannot use', () => {
  assert.equal(typedNumber(' 18 %'), '18');
  assert.equal(typedNumber('0.50'), '0.5');
  assert.equal(typedNumber('  '), '');
  assert.equal(typedNumber('abc'), null);
  assert.equal(typedNumber('101', 0, 100), null);
});

test('pressing a column sorts by it, then turns it round and back', () => {
  const s = { filters: EMPTY, sort: 'score' as const };
  assert.deepEqual(pressSort(s, 'pe'), { sort: 'pe' });
  assert.deepEqual(pressSort({ ...s, sort: 'pe' }, 'pe'), { sort: 'pe', order: 'desc' });
  assert.deepEqual(pressSort({ ...s, sort: 'pe', order: 'desc' }, 'pe'), { sort: 'pe' });
  assert.equal(sortWords('pe'), 'Lowest P/E');
  assert.equal(sortWords('roe', 'asc'), 'Lowest ROE');
  assert.equal(sortWords('change_pct'), 'Rose most today');
  assert.equal(sortWords('change_pct', 'desc', 'on 23 Nov'), 'Rose most on 23 Nov');
});

test('a row shows what was filtered or sorted on', () => {
  assert.deepEqual(rowFigures(fromQuery('min_roe=18&max_de=0.5')), ['roe', 'de']);
  assert.deepEqual(rowFigures(fromQuery('sort=pe')), ['pe']);
  assert.deepEqual(rowFigures(fromQuery('cap=large')), ['pe', 'roe']);
});

test('the checklist and the profiles draw the size lines where sizeOf does', () => {
  const said = { large: 'large', mid: 'mid-sized', small: 'small' };
  for (const cap of [200_000, 100_000, 99_999, 30_000, 29_999, 5_000]) assert.ok(sizeCheck(cap).figure.endsWith(` · ${said[sizeOf(cap)!]}`), String(cap));
  assert.match(sizeCheck(4_999).figure, /very small$/); // the smallest of the small
  for (const r of Object.values(RULES)) assert.equal(sizeOf(r.minCap), r.caps.at(-1));
});

test('sizes and page ranges', () => {
  assert.deepEqual([100_000, 99_999, 30_000, 10, null].map(sizeOf), ['large', 'mid', 'mid', 'small', null]);
  assert.equal(pageRange(1, 25, 86), '1–25 of 86');
  assert.equal(pageRange(4, 25, 86), '76–86 of 86');
});
