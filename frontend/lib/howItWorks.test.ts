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

test('the lines between the words are the backend’s', () => {
  const src = read('backend/stocksense/scoring.py');
  assert.match(src, /^CUTOFFS = "lines"/m);
  const table = (name: string) => Object.fromEntries([...src.match(new RegExp(`^${name}: [^{]*\\{([^}]*)\\}`, 'm'))![1].matchAll(/"(\w+)": \(([\d.]+), ([\d.]+)\)/g)].map(([, k, a, b]) => [k, [Number(a), Number(b)]]));
  const by = (k: string) => MEASURES.find(m => m.key === k)!;
  const same = table('SAME_LINES');
  for (const k of ['roe', 'cagr', 'promoter']) assert.deepEqual([by(k).weak, by(k).strong], [`Below ${same[k][0]}%`, `${same[k][1]}% or more`]);
  assert.deepEqual([by('de').weak, by('de').strong], [`Above ${same.de[0]}`, `${same.de[1]} or less`]);
  const { nbfc, utilities } = table('DEBT_LINES');
  assert.ok(by('de').lines.includes(`Lenders have ${nbfc[0]} and ${nbfc[1]}, power and water companies ${utilities[0]} and ${utilities[1]}`));
  const span = (rows: number[][], i: number) => [Math.min(...rows.map(r => r[i])), Math.max(...rows.map(r => r[i]))];
  const pe = Object.values(table('PE_LINES')), margin = Object.values(table('MARGIN_LINES'));
  assert.ok(pe.length > 10 && margin.length > 10);
  assert.deepEqual([by('pe').weak, by('pe').strong], [`Above ${span(pe, 0).join(' to ')}`, `${span(pe, 1).join(' to ')}, or less`]);
  assert.deepEqual([by('margin').weak, by('margin').strong], [`Below ${span(margin, 0).join('% to ')}%`, `${span(margin, 1).join('% to ')}%, or more`]);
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

test('without Yahoo no row names it, and every row it had is rewritten', () => {
  assert.equal(sourcesFor(false, 30, undefined), SOURCES);
  assert.ok(SOURCES.some(s => s.from.includes('Yahoo')));
  assert.doesNotMatch(JSON.stringify([sourcesFor(false, 30, true), sourcesFor(true, 30, true)]), /Yahoo|Screener|SENSEX/);
  assert.equal(sourcesFor(false, 30, true).filter((s, i) => s.from !== SOURCES[i].from).length, 3);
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
    score: ['one tradable share in twenty', '35% of the score', 'This one adds 260 that have since left the exchange', '**not met**'],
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

// The report leads with the latest run and keeps the first one below, under a heading of its own.
const latest = read('ml/reports/score-track-record-2026-12.md').split('\n# The first run')[0].replace(/\r/g, '');
const row = (label: string) => latest.split('\n').find(l => l.startsWith(`| ${label}`))!.split('|').slice(2, 4).map(c => c.trim());

test('the score’s figures are those of the latest run, not of an earlier one', () => {
  const said = FINDINGS.find(f => f.id === 'score')!.detail.join(' ');
  const gaps = row('Strong minus Weak, average return').map(c => c.match(/^([+−])([\d.]+) points \(−([\d.]+) to \+([\d.]+)\)$/)!);
  const way = (sign: string) => (sign === '+' ? 'better' : 'worse');
  const [one, three] = gaps;
  assert.ok(said.includes(`Over one year Strong did ${one[2]} percentage points ${way(one[1])} than Weak on average, but the real gap could lie anywhere from ${one[3]} points worse to ${one[4]} better`));
  assert.ok(said.includes(`Over three years it did ${three[2]} points ${way(three[1])}, somewhere between ${three[3]} worse and ${three[4]} better`));
  assert.ok(said.includes(`on ${row('Dates Strong was ahead')[0].match(/of (\d+)$/)![1]} dates since 2012`));
});

test('what the page says about the missing companies is what the fairness test found', () => {
  const said = FINDINGS.find(f => f.id === 'score')!.detail.join(' ');
  assert.ok(row("If every departed share we can't score had been Strong").every(c => c.startsWith('−')) && said.includes('Count them all as Strong, and Strong did worse than Weak'));
  assert.ok(row('If every one had been Weak').every(c => c.startsWith('+')) && said.includes('Count them all as Weak, and it did better'));
});

test('the count of shares that lost half stays off the page: the missing companies could turn it round', () => {
  const [one, three] = latest.split('\n').filter(l => l.startsWith('| lost half')).map(l => l.split('|').slice(-3, -1).map(c => Number(c.replace(/[* ]/g, ''))));
  assert.ok(one[0] > 0 && one[1] < 0 && three[0] > 0 && three[1] < 0); // each row: with them as Strong, then as Weak
  assert.doesNotMatch(JSON.stringify(FINDINGS.filter(f => f.study.includes('score-track-record'))), /lost (half|money)|half (of )?(its|their) value|safer/i);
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
