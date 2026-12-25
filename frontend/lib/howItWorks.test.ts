// node --test lib/howItWorks.test.ts
// The page explains rules that live in the backend and numbers that live in our studies. These tests read both.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { BANDS, coverage, FINDINGS, GAPS, LEAST_MEASURES, LEAST_PEERS, MEASURES, OLDEST_FILING_DAYS, PEER_SHARE, runsTo, sourcesFor, SOURCES } from './howItWorks.ts';

const repo = (p: string) => new URL(`../../${p}`, import.meta.url);
const read = (p: string) => readFileSync(repo(p), 'utf8');

test('the weights are the score’s own, and add up to 100', () => {
  const weights = read('backend/stocksense/scoring.py').match(/WEIGHTS: dict[^{]*\{([^}]*)\}/)![1];
  const real = Object.fromEntries([...weights.matchAll(/"(\w+)": ([\d.]+)/g)].map(([, k, v]) => [k, Math.round(Number(v) * 100)]));
  assert.deepEqual(Object.fromEntries(MEASURES.map(m => [m.key, m.weight])), real);
  assert.equal(MEASURES.reduce((a, m) => a + m.weight, 0), 100);
});

test('the fixed scales run from and to where the backend’s do', () => {
  const src = read('backend/stocksense/scoring.py');
  const by = (k: string) => MEASURES.find(m => m.key === k)!;
  const [, lender, other] = src.match(/band = (\d+) if sector in BANK_SECTORS else (\d+)/)!;
  assert.ok(src.includes('100 - (value - 8) / band * 100'));
  assert.equal(by('pe').low, `${8 + Number(other)} or more`);
  assert.equal(by('pe').lenders, `${8 + Number(lender)} or more to 8 or less`);
  assert.ok(src.includes('100 - (value - 3) / 12 * 100') && src.includes('100 - value / 3.5 * 100'));
  for (const [key, full] of [['roe', 50], ['margin', 38], ['promoter', 80], ['cagr', 55]] as const) {
    assert.ok(src.includes(`value / ${full} * 100`), key);
    assert.equal(by(key).high, `${full}%`);
  }
});

test('bands, shares and limits match the backend', () => {
  assert.ok(read('backend/stocksense/api/app.py').includes(`"Strong" if score >= ${BANDS.strong} else "Fair" if score >= ${BANDS.fair} else "Weak"`));
  assert.ok(read('backend/stocksense/blend.py').includes(`RELATIVE_WEIGHT = ${PEER_SHARE / 100}`));
  assert.match(read('backend/stocksense/scoring.py'), new RegExp(`^MIN_METRICS = ${LEAST_MEASURES}\\b`, 'm'));
  assert.match(read('backend/stocksense/benchmarks.py'), new RegExp(`^MIN_PEERS = ${LEAST_PEERS}\\b`, 'm'));
  assert.match(read('backend/stocksense/filing_metrics.py'), new RegExp(`^MAX_AGE_DAYS = ${OLDEST_FILING_DAYS}\\b`, 'm'));
  assert.match(read('backend/stocksense/extra_watch.py'), /^MAX_AGE_DAYS = 5\b/m);
  assert.ok(read('backend/stocksense/api/app.py').includes('NEWS_TTL_SECONDS = 15 * 60') && read('backend/stocksense/api/app.py').includes('IPO_TTL_SECONDS = 5 * 60'));
});

test('every file named is one the API dates, with the weekly ones called weekly', () => {
  const src = read('backend/stocksense/published.py');
  for (const s of SOURCES) for (const f of s.files ?? []) {
    const kind = src.match(new RegExp(`"${f.replace('.', '\\.')}": (\\w+)`))?.[1];
    assert.ok(kind, f);
    assert.equal(kind === 'WEEKLY', /once a week/.test(s.age), `${f} is ${kind}`);
  }
});

test('a row runs to its oldest file, and to nothing when one is unknown', () => {
  const files = { 'a.json': '2026-12-24', 'b.json': '2026-12-20', 'c.json': null };
  assert.equal(runsTo(['a.json', 'b.json'], { files }), '2026-12-20');
  assert.equal(runsTo(['a.json', 'c.json'], { files }), null);
  assert.equal(runsTo(['missing.json'], { files }), null);
  assert.equal(runsTo(undefined, { files }), null);
  assert.equal(runsTo(['a.json'], null), null);
});

test('coverage counts companies still traded, and says nothing for the spare copy', () => {
  assert.deepEqual(coverage({ stocks: 2684, stale: 51, scored: 2516 }), { companies: 2633, scored: 2516, none: 117 });
  assert.equal(coverage({ stocks: 70, stale: 0, scored: 65 }), null);
  assert.equal(coverage(null), null);
});

test('every finding rests on a study that holds its numbers', () => {
  const held: Record<string, string[]> = {
    score: ['+1.5 points (−2.7 to +5.9)', '−3.5 points (−18.6 to +11.6)', 'one tradable share in eleven', '35% of the score'],
    profile: ['None of the three did clearly better than simply taking every company of its size'],
    insiders: ['about 7 percentage points more', '45 in 100', 'About 232 shares a date'],
    ipo: ['436 have six months of trading', '| no clear difference |', '0.53 (0.46 to 0.61)'],
    news: ['at or near chance level', 'fading by two weeks'],
  };
  for (const f of FINDINGS) {
    assert.ok(existsSync(repo(f.study)), f.study);
    const text = read(f.study).replace(/\s+/g, ' ');
    for (const n of held[f.id]) assert.ok(text.includes(n), `${f.study}: ${n}`);
  }
  assert.deepEqual(Object.keys(held).sort(), FINDINGS.map(f => f.id).sort());
});

test('the page never says or hints that the score or the checks beat the market', () => {
  const all = JSON.stringify([FINDINGS, GAPS, SOURCES, MEASURES]);
  assert.doesNotMatch(all, /beat the (market|NIFTY)|outperform|\bbest\b|recommend|top pick/i);
});

test('with old prices on purpose, the table says so and names no live source for them', () => {
  assert.equal(sourcesFor(false, 30), SOURCES);
  const late = sourcesFor(true, 30);
  assert.equal(late.length, SOURCES.length);
  assert.equal(late.filter((s, i) => s !== SOURCES[i]).length, 3);
  assert.match(late[0].age, /^At least 30 days old/);
  assert.doesNotMatch(late.map(s => `${s.from} ${s.age}`).join(' '), /one-day chart|SENSEX|trading hours|last day’s close/);
});
