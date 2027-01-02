// node --test lib/ipo.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { Ipo, Listing, PipelineIssue } from './api.ts';
import { answers, chanceText, companyKey, findEntry, foundIn, fullName, ipoEntries, issueFor, lotShares, QUESTIONS, timesText, timetable, toRead, unreadText, whenText } from './ipo.ts';

const flag = { id: 'f', title: 'Depends on a few customers', severity: 'medium', summary: '', track_record: null };
const issue = (company: string, more: Partial<PipelineIssue> = {}): PipelineIssue =>
  ({ company, filed: '2026-12-16', url: '', price_band: null, price_band_url: null, pages: 400, flags: [flag], clear: 8, low: 3, symbol: null, ...more });
const ipo = (symbol: string, name: string, more: Partial<Ipo> = {}): Ipo => ({
  symbol, name, board: 'mainboard', status: 'open', opens: '2026-12-21', closes: '2026-12-23', price_low: 100, price_high: 105, shares_offered: 1, size_crore: 100,
  subscription: { qib: null, nii: null, retail: null, employees: null, total: null, updated_at: null }, demand: { level: 'early', summary: '' }, ...more,
});
const listing = (symbol: string, name: string, board = 'mainboard'): Listing => ({ symbol, name, board, listed: '2026-12-18', issue_price: 100, price: null, return_pct: null });
const board = (open: Ipo[], upcoming: Ipo[] = []) => ({ updated_at: '', open, upcoming });
const pipeline = (...issues: PipelineIssue[]) => ({ updated_at: null, window_days: 45, issues });
const TODAY = '2026-12-22';

test('the same company written two ways has one key', () => {
  for (const [a, b] of [
    ['Anjali LabTech Limited', 'Anjali Labtech Limited'],
    ['Sagar Defence Engineering Limite', 'Sagar Defence Engineering Limited'], // SEBI's register cuts it short
    ['TMC TRANSFORMERS (INDIA) LIMITED', 'TMC Transformers (India) Ltd.'],
    ['M. K. Sons Fine Jewels Limited', 'M K Sons Fine Jewels Ltd'],
    ['Foodlink F&B Holdings (India) Limited', 'Foodlink F & B Holdings India Limited'],
    ['The Example Company Limited', 'Example Company Ltd'],
  ]) assert.equal(companyKey(a), companyKey(b), `${a} / ${b}`);
});

test('near-miss names stay apart', () => {
  for (const [a, b] of [
    ['Eco Fuel Systems (India) Limited', 'Eco Fuel Systems Limited'],
    ['Hero Motors Limited', 'Hero MotoCorp Limited'],
    ['Krishna Buildspace Limited', 'Krishna Buildtech Limited'],
    ['Veritas Finance Limited', 'Veritas Housing Finance Limited'],
    ['SS Retail Limited', 'SSS Retail Limited'],
    ['Jindal Supreme (India) Limited', 'Jindal (India) Limited'],
  ]) {
    assert.notEqual(companyKey(a), companyKey(b), `${a} / ${b}`);
    assert.equal(issueFor(a, [issue(b)]), null);
  }
});

test('a name too short to be sure of, or empty, matches nothing', () => {
  assert.equal(issueFor('ABC Limited', [issue('ABC Limited')]), null);
  assert.equal(issueFor('', [issue('')]), null);
});

test('of two filings by one company the newest is used', () => {
  const old = issue('Example Foods Limited', { filed: '2026-11-20' }), latest = issue('Example Foods Ltd', { filed: '2026-12-10' });
  assert.equal(issueFor('Example Foods Limited', [old, latest]), latest);
  const all = ipoEntries(null, pipeline(latest, old), [], TODAY);
  assert.equal(all.length, 1);
});

test('board, filings and listings join without repeating a company', () => {
  const all = ipoEntries(
    board([ipo('LATE', 'Late Limited', { closes: '2026-12-24' }), ipo('SOON', 'Soon Foods Limited', { closes: '2026-12-22' })], [ipo('NEXT', 'Next Mills Limited', { opens: '2026-12-28' })]),
    pipeline(issue('Soon Foods Ltd'), issue('Waiting Mills Limited'), issue('Done Steel Limited'), issue('Past Paper Limited', { closes: '2026-12-10' })),
    [listing('DONE', 'Done Steel Limited')], TODAY);
  assert.deepEqual(all.map(e => [e.id, e.stage, !!e.issue]), [
    ['SOON', 'open', true], ['LATE', 'open', false], ['NEXT', 'coming', false],
    ['waitingmills', 'filed', true], ['donesteel', 'listed', true], ['pastpaper', 'listed', true],
  ]);
});

test('an SME issue never takes a prospectus result, even with the same name', () => {
  const [e] = ipoEntries(board([ipo('SAME', 'Same Name Limited', { board: 'sme' })]), pipeline(issue('Same Name Limited')), [], TODAY);
  assert.equal(e.issue, null);
  assert.equal(foundIn(e.issue).state, 'unchecked');
});

test('a name cut short is finished, and others are left alone', () => {
  assert.equal(fullName('Sagar Defence Engineering Limite'), 'Sagar Defence Engineering Limited');
  assert.equal(fullName('ALPHA LIMIT'), 'ALPHA LIMITED');
  assert.equal(fullName('Alpha Limited'), 'Alpha Limited');
  assert.equal(fullName('NDR InvIT Trust'), 'NDR InvIT Trust');
});

test('either source alone still gives a list', () => {
  assert.equal(ipoEntries(null, pipeline(issue('Waiting Mills Limited')), null, TODAY).length, 1);
  assert.equal(ipoEntries(board([ipo('A', 'Alpha Foods Limited')]), null, null, TODAY)[0].issue, null);
  assert.deepEqual(ipoEntries(null, null, null, TODAY), []);
});

test('an address finds its entry by symbol or by filing', () => {
  const all = ipoEntries(board([ipo('SOON', 'Soon Foods Limited')]), pipeline(issue('Hotel Polo Towers Limited')), [], TODAY);
  assert.equal(findEntry(all, 'soon')?.name, 'Soon Foods Limited');
  assert.equal(findEntry(all, 'hotelpolotowers')?.stage, 'filed');
  assert.equal(findEntry(all, 'nope'), null);
  const matched = ipoEntries(board([ipo('SOON', 'Soon Foods Limited')]), pipeline(issue('Soon Foods Ltd')), [], TODAY);
  assert.equal(findEntry(matched, 'soonfoods')?.id, 'SOON'); // the address it had before it got a symbol
  assert.equal(findEntry(all, null), null);
});

test('an unread prospectus is not called clear', () => {
  assert.equal(foundIn(issue('A', { pages: 0, flags: [] })).text, 'Prospectus not checked');
  assert.equal(foundIn(issue('A', { flags: [] })).text, 'Nothing serious found');
  assert.equal(foundIn(issue('A')).text, '1 thing to read closely');
  assert.equal(foundIn(issue('A', { flags: [flag, flag] })).text, '2 things to read closely');
});

test('dates and bids in words', () => {
  const [open, coming] = ipoEntries(board([ipo('A', 'Alpha Foods Limited')], [ipo('B', 'Beta Foods Limited', { opens: '2026-12-28' })]), null, null, TODAY);
  assert.equal(whenText(open, TODAY), 'Closes tomorrow');
  assert.equal(whenText(open, '2026-12-23'), 'Closes today');
  assert.equal(whenText(open, '2026-12-24'), 'Closed 23 Dec');
  assert.equal(whenText(coming, TODAY), 'Opens 28 Dec');
  assert.deepEqual([15.045, 3.24, 1, 0.217, 0].map(timesText), ['15 times', '3.2 times', '1 time', '0.22 times', '0 times']);
});

test('a lot holds what ₹10,000 to ₹15,000 buys, and never less than a share', () => {
  assert.deepEqual(lotShares(106), [95, 141]);
  assert.deepEqual(lotShares(14_000), [1, 1]);
  assert.equal(lotShares(16_000), null);
  assert.equal(lotShares(8_000), null); // two shares are over the range and one is under it
  assert.equal(lotShares(null), null);
});

test('the days after closing skip weekends and exchange holidays', () => {
  const none = () => false;
  assert.deepEqual(timetable('2026-12-30', none), { allotted: '2026-12-31', freed: '2027-01-01', trades: '2027-01-04' });
  assert.deepEqual(timetable('2026-12-23', d => d === '2026-12-25'), { allotted: '2026-12-24', freed: '2026-12-28', trades: '2026-12-29' });
});

test('the chance is a floor, and nothing is said without bids', () => {
  assert.equal(chanceText(null), null);
  assert.equal(chanceText(0), null);
  assert.match(chanceText(0.4)!, /would get what they asked for/);
  assert.match(chanceText(1.2)!, /aren’t enough shares/);
  assert.match(chanceText(9.4)!, /about 1 in 9 .* better than that/);
});

test('the five questions cover every check once', () => {
  const rules = [...readFileSync(new URL('../../backend/stocksense/rhp.py', import.meta.url), 'utf8').matchAll(/Rule\("([a-z-]+)"/g)].map(m => m[1]);
  assert.ok(rules.length >= 10, 'the rules were found in the backend');
  assert.deepEqual(QUESTIONS.flatMap(q => q.rules).sort(), rules.sort());
});

test('what was read is told, and what could not be read is said', () => {
  const read = issue('A Limited', { clear_ids: ['offer-for-sale'], notes: { 'offer-for-sale': 'All the shares are new ones.' }, unread_ids: ['losses', 'criminal-proceedings', 'litigation'] });
  const by = (list: ReturnType<typeof answers>) => Object.fromEntries(list.map(a => [a.question.id, a]));
  const a = by(answers(read, null));
  assert.deepEqual([a.money.notes, a.money.unread], [['All the shares are new ones.'], null]);
  assert.deepEqual([a.profit.unread, a.profit.clear], ['We couldn’t read the profit of each year, so look yourself.', false]);
  assert.equal(a.law.unread, 'We couldn’t read the table of cases, so look yourself.'); // once, for its two checks
  assert.deepEqual(by(answers(read, 'both')).money.notes, []); // NSE says owners sell too: the two never contradict each other
  assert.equal(unreadText(['offer-for-sale', 'losses']), 'We couldn’t read who is selling the shares or the profit of each year, so look yourself.');
});

test('findings land under their question, and silence is never called clear', () => {
  const pledge = { ...flag, id: 'promoter-pledge', severity: 'high' as const };
  const read = issue('A Limited', { flags: [pledge], minor: [{ id: 'litigation', summary: 'Two cases.' }], clear_ids: ['auditor-remarks', 'related-party', 'offer-for-sale', 'general-corporate-purposes', 'losses'] });
  const by = (list: ReturnType<typeof answers>) => Object.fromEntries(list.map(a => [a.question.id, a]));
  const a = by(answers(read, null));
  assert.deepEqual([a.debt.flags, a.debt.clear], [[pledge], false]);
  assert.deepEqual([a.law.minor, a.law.clear], [['Two cases.'], false]);
  assert.equal(a.accounts.clear, true);
  assert.equal(a.profit.clear, false); // only one of its four checks is known to be clear
  assert.equal(a.money.clear, true);
  const owners = by(answers(read, 'owners')); // NSE knows that owners are selling
  assert.equal(owners.money.clear, false);
  assert.match(owners.money.seller!, /The company gets none/);
  assert.ok(answers(issue('A Limited', { pages: 0, clear_ids: ['auditor-remarks', 'related-party'] }), null).every(x => !x.clear && !x.flags.length));
  assert.ok(answers(issue('Older Limited', { flags: [] }), 'unheard-of').every(x => !x.clear && x.seller === null));
});

test('a smaller sale by the owners is told, but is not one to read closely', () => {
  const flags = [{ id: 'losses', severity: 'medium' }, { id: 'offer-for-sale', severity: 'low' }];
  assert.deepEqual(toRead(flags), { serious: [flags[0]], ownersSold: true });
  assert.deepEqual(toRead([{ id: 'offer-for-sale', severity: 'high' }]), { serious: [{ id: 'offer-for-sale', severity: 'high' }], ownersSold: false });
});
