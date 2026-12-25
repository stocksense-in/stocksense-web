// node --test lib/metricPages.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { UsualMetric } from './api.ts';
import { METRIC_SLUGS } from './addresses.ts';
import { LESSON_NAMES } from './lessonNames.ts';
import { METRIC_KEYS } from './metricContent.ts';
import { basis, belowZero, between, byMiddle, exact, METRIC_PAGES, metricDescription, movesWithPrices, round, usualWords } from './metricPages.ts';
import { ownMeta } from './seo.ts';
import type { MetricKey } from './types.ts';

const usual = (metric: MetricKey, over: Partial<UsualMetric> = {}): UsualMetric => ({
  metric, period: '2026-09-30', read_on: '2026-12-25', from_filings: 2033, below_zero: 285, groups: [],
  everyone: { companies: 2430, p10: -0.82, p25: 4.51, median: 10.7, p75: 16.9, p90: 26.03 }, ...over,
});

test('every metric has a whole page', () => {
  for (const k of METRIC_KEYS) {
    const p = METRIC_PAGES[k];
    assert.match(p.title, /^What is (a )?good .+\?$/, k);
    assert.ok(p.what.endsWith('.') && p.answer.endsWith('.') && p.sum.lines.length >= 2 && p.sum.then.endsWith('.'), k);
    assert.ok(p.misleads.length >= 3 && p.beside.length >= 2 && p.lesson in LESSON_NAMES, k);
    assert.ok(p.beside.every(b => b.k !== k && b.text.endsWith('.')), k);
  }
});

test('titles and descriptions fit search results, with the figures or without', () => {
  for (const k of METRIC_KEYS) for (const u of [null, usual(k), usual(k, { everyone: null })]) {
    const d = metricDescription(k, u);
    assert.ok(d.length >= 50 && d.length <= 170, `${k}: ${d.length}`);
    assert.ok(METRIC_PAGES[k].title.length <= 60);
    assert.equal(ownMeta({ path: `/learn/${METRIC_SLUGS[k]}`, title: METRIC_PAGES[k].title, description: d }).alternates.canonical, `/learn/${METRIC_SLUGS[k]}`);
  }
  assert.match(metricDescription('roe', usual('roe')), /^Half of 2,430 NSE companies have a return on equity between 5% and 17%\./);
});

test('no words that tip, and no price', () => {
  for (const k of METRIC_KEYS) {
    const all = JSON.stringify(METRIC_PAGES[k]);
    assert.doesNotMatch(all, /\b(best|recommended|top pick|undervalued|you should buy|worth buying)\b/i, k);
    // Every company named with a figure is named with a filed one: the P/E page has none.
    if (movesWithPrices(k)) assert.doesNotMatch(all, /IndiGo|HDFC|Hindustan|ITC|Infosys|TCS/, k);
  }
});

test('the P/E is the only one that moves with prices, and its figures never reach the server’s words', () => {
  assert.deepEqual(METRIC_KEYS.filter(movesWithPrices), ['pe']);
  assert.equal(metricDescription('pe', usual('pe')), METRIC_PAGES.pe.short);
  assert.match(readFileSync(new URL('./server.ts', import.meta.url), 'utf8'), /if \(movesWithPrices\(k\)\) return null;/);
});

test('the sums are right', () => {
  const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} isn’t ${b}`);
  near(2 * 1.2 ** 5, 5, 0.05); // a P/E of 50 growing into one of 20
  near((10 - 80 * 0.08) / 20 * 100, 18, 0.01); // the shop with loans
  assert.ok(5 - 80 * 0.08 < 0);
  near((1000 - 880 - 20 - 25) / 1000 * 100, 7.5, 0.01);
  near(1 - (1000 - 880 * 1.03 - 20) * 0.75 / 75, 0.25, 0.02); // costs up 3%, the same rate of tax
  near(100 * 1.1 ** 3, 133, 0.2);
  near(((100 / 60) ** (1 / 3) - 1) * 100, 19);
  near(60 / 120 * 100, 50, 0);
  near((2280.9 + 85022.2) / 5021.2, 17.4, 0.05); // IndiGo's filed balance sheet, ₹ crore, 30 September 2026
  assert.ok(2280.9 / 5021.2 < 0.5);
  near(15062 / 68359 * 100, 22, 0.1); // Hindustan Unilever, four quarters to September 2026
  near(10607 / 68359 * 100, 15.5, 0.1);
  near(((309971.6 / 126886.2) ** (1 / 3) - 1) * 100, 35); // HDFC Bank, year to March 2023 to 2026
  near(253856.2 / 126886.2, 2, 0.01);
});

test('figures read as a beginner would say them', () => {
  assert.equal(round('roe', -0.4), '0%');
  assert.equal(round('cagr', -3.87), '−4%');
  assert.equal(round('de', 0.66), '0.7');
  assert.equal(round('pe', 1234.4), '1,234');
  assert.deepEqual([exact('roe', 13.01), exact('de', 0.281), exact('pe', 39), exact('roe', -0.04), exact('margin', -1.26)], ['13.0%', '0.28', '39.0', '0.0%', '−1.3%']);
  assert.equal(between('margin', { p25: -1.68, p75: 13.9 }), '−2% to 14%');
  assert.equal(between('de', { p25: 0.01, p75: 0.38 }), '0 to 0.4');
  assert.equal(usualWords('roe', usual('roe')), 'Of the 2,430 NSE companies with this figure, half are between 5% and 17%, and the middle one is at 11%. One in ten is above 26%.');
  assert.equal(usualWords('roe', null), null);
  assert.equal(belowZero('pe', 286), 'Another 286 made a loss over their last four quarters, so they have no P/E.');
  assert.equal(belowZero('roe', 0), null);
  assert.equal(belowZero('de', 3), null);
});

test('it says where the figures are from, and as of when', () => {
  assert.equal(basis('roe', usual('roe')), 'Each company’s newest accounts, for most of them to 30 September 2026, as read on 25 December 2026. 2,033 of the 2,430 figures come from the companies’ own filings, the rest from Yahoo Finance.');
  assert.match(basis('pe', usual('pe'), true), /^Each company’s newest accounts, for most of them to 30 September 2026\. /);
  assert.match(basis('promoter', usual('promoter', { from_filings: 2430 })), /All of it comes from the companies’ own filings\.$/);
  assert.equal(basis('roe', usual('roe', { period: null, read_on: null, from_filings: 0 })), 'The newest figure for each company.');
});

test('kinds of business go from the highest middle company to the lowest', () => {
  const g = (label: string, median: number) => ({ sector: label, label, companies: 10, p25: 0, median, p75: 1 });
  const groups = [g('B', 1), g('C', 3), g('A', 1)];
  assert.deepEqual(byMiddle(groups).map(x => x.label), ['C', 'A', 'B']);
  assert.equal(groups[0].label, 'B'); // the list it was given stays as it was
});
