// node --test lib/ipo.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Ipo, Listing, PipelineIssue } from './api.ts';
import { companyKey, findEntry, foundIn, fullName, ipoEntries, issueFor, timesText, whenText } from './ipo.ts';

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
