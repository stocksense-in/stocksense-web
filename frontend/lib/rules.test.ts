// node --test lib/rules.test.ts
// Holds the site to lib/rules.ts: every figure from the table, every sentence that can't take one listed and still true, and the
// results the same as before there was a table. What happens when a rule changes is tried out in lib/rulesChange.test.ts.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { AFTER_LESSONS, LESSONS } from './course.ts';
import { HINDI } from './courseHindi.ts';
import { RECALL } from './recallQuestions.ts';
import { CHECKED, dayInIndia, EVERY_SLAB, nextFrom, rulesOfYear, rulesOn, TABLE, TEXT_DAY, yearOf } from './rules.ts';
import { PINS, type Pin } from './rulesPins.ts';
import { changes, changeText } from './rulesChanges.ts';
import { withRules, wordsOn } from './rulesLessons.ts';
import { count, dueDays, inr, pct, time } from './rulesWords.ts';
import { termOf, yearTax, type Gain } from './tax.ts';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
const today = dayInIndia(new Date());

test('the table runs forward, and each entry says what changed and why', () => {
  TABLE.forEach((e, i) => {
    assert.match(e.from, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(i === 0 || e.from > TABLE[i - 1].from, `${e.from} comes after ${TABLE[i - 1]?.from}`);
    assert.ok(e.why.length > 20 && Object.keys(e.set).length > 0, e.from);
    const r = rulesOn(e.from);
    for (const k of ['short', 'long', 'longOther', 'cess', 'stt', 'sttSameDay', 'sttFund', 'sttEtf', 'stamp', 'stampSameDay', 'stampFund', 'gst', 'exchange', 'sebi'] as const) assert.ok(r[k] >= 0 && r[k] < 1, `${e.from}: ${k} is a part of the whole, so 20% is 0.20`);
    assert.ok(r.slabs.every(s => Number.isInteger(s) && s >= 0 && s < 100), `${e.from}: slabs are whole percentages`);
  });
  assert.ok(CHECKED.on <= today, 'checked on a day that has been');
});

test('which rules hold on a day', () => {
  assert.equal(rulesOn('2020-01-01'), rulesOn('2024-07-23'));
  assert.equal(rulesOn('2026-12-22').short, 0.2);
  assert.equal(rulesOfYear('2026-12-22'), rulesOn('2027-03-31'));
  assert.equal(nextFrom(TABLE[TABLE.length - 1].from), null);
  assert.equal(yearOf('2027-03-31').label, '2026-27');
  assert.ok(EVERY_SLAB.includes(30));
});

test('figures in words', () => {
  assert.deepEqual([0.125, 0.2, 0.00005, 0.0000297, 0.00001, 0.04].map(pct), ['12.5%', '20%', '0.005%', '0.00297%', '0.001%', '4%']);
  assert.deepEqual([12, 24, 18, 36].map(time), ['a year', 'two years', '18 months', 'three years']);
  assert.equal(dueDays(['06-15', '09-15', '12-15', '03-15']), '15 June, September, December and March'); assert.equal(dueDays(['06-15', '03-31']), '15 June and 31 March');
  assert.equal(inr(125_000), '₹1,25,000'); assert.equal(count(8), 'eight');
});

test('no lesson is left with a name in braces, and a name nobody knows stops the build', () => {
  assert.doesNotMatch(JSON.stringify([LESSONS, AFTER_LESSONS, HINDI, RECALL]), /\{\w+\}/);
  assert.throws(() => withRules('at {shrot}'), /No rule is called \{shrot\}/);
  const used = new Set([...`${read('lib/course.ts')}${read('lib/courseHindi.ts')}${read('lib/recallQuestions.ts')}`.matchAll(/\{([a-z]+[A-Z]?\w*)\}/g)].map(m => m[1]));
  for (const name of Object.keys(wordsOn(TEXT_DAY))) assert.ok(used.has(name), `{${name}} is used nowhere`);
});

test('every answer in the lessons and questions is different from the others', () => {
  const asked = [...LESSONS, ...AFTER_LESSONS].flatMap(l => l.quiz).concat(Object.values(RECALL).flat(), Object.values(HINDI).flatMap(h => h.quiz) as never);
  for (const q of asked) assert.equal(new Set(q.options.map(o => o.text)).size, q.options.length, q.q);
});

// ── sentences that can't take a figure ──────────────────────────────────────

/** What is wrong with a pinned sentence on a day, by the rules of that day and the ones still to begin. */
function untrue(p: Pin, day: string): string | null {
  if (!read(p.file).includes(p.text)) return `${p.file}: “${p.text}” isn't there any more. Change or remove its line in lib/rulesPins.ts`;
  if (!p.holds(rulesOn(day))) return `${p.file}: “${p.text}” is no longer true. It needs this: ${p.needs}`;
  for (let d = nextFrom(day); d; d = nextFrom(d)) if (!p.holds(rulesOn(d)) && !(p.until && p.until <= d)) return `${p.file}: “${p.text}” stops being true on ${d}. It needs this: ${p.needs}`;
  return null;
}
test('every sentence that speaks of a rule without taking its figure is still true', () => assert.deepEqual(PINS.flatMap(p => untrue(p, today) ?? []), []));

const FIGURE = /\b12\.5\s?%|\b1\.25 ?(lakh|लाख)|1,25,000|\b125_?000\b|\b0\.(1|015|005|001|025|003|00297|0001)%|15\.93|₹16\b|\b2[34] (July|जुलाई) 2024|(April|अप्रैल) 2023|(1|31) (February|January) 2018|(2018-02-01|2023-04-01|2024-07-23)/i;
const ABOUT = /\b(taxed|taxable|cess|TDS|STT|stamp duty|long-term|short-term|slab|ELSS|GST|capital gains?)\b|\btax (is|of|on|rate)|टैक्स/i;
const AMOUNT = /\b(4|5|8|10|15|18|20|30)%|\b(12|18|24|36) (months?|महीने)|\b(within|over|under|after|until|last|next|for|more than) (a|one|two|three|eight|five) years?\b|₹(10,000|50,000|1 lakh)\b|(एक|दो|तीन|8) साल/i;
/** Lines that look like a rule and aren't one. */
const OTHER = [/20% tax first to the UPI/, /₹1\.25 lakh" and "₹1\.25 लाख/, /₹10,000 would be the amount to move/, /MIN_POSITION = 10_000/];

test('no page has a tax figure of its own', () => {
  const files: string[] = [];
  const walk = (dir: string) => { for (const f of readdirSync(new URL(dir, root))) {
    const p = `${dir}${f}`;
    if (statSync(new URL(p, root)).isDirectory()) { if (!/^lib\/(data|fixtures)$/.test(p)) walk(`${p}/`); } else if (/\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) && !/^lib\/(rules|budget)\w*\.ts$/.test(p)) files.push(p);
  } };
  ['app/', 'components/', 'lib/'].forEach(walk);
  assert.ok(files.length > 300, String(files.length));
  const found: string[] = [];
  for (const file of files) {
    let text = read(file);
    for (const p of PINS) if (p.file === file) text = text.replaceAll(p.text, '');
    text.split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\/?\*)/.test(line) || OTHER.some(o => o.test(line))) return;
      for (const s of line.replace(/\s\/\/ .*$/, '').split(/(?<=[.?!।])\s+|',\s*'/)) if (FIGURE.test(s) || (ABOUT.test(s) && AMOUNT.test(s))) found.push(`${file}:${i + 1}: ${s.trim().slice(0, 200)}`);
    });
  }
  assert.deepEqual(found, [], 'Take the figure from lib/rules.ts, or list the sentence in lib/rulesPins.ts with what it needs');
});

test('the server has no tax on shares of its own', () => {
  const dir = new URL('../backend/stocksense/', root), found: string[] = [];
  const walk = (d: URL) => { for (const f of readdirSync(d)) { const u = new URL(f, d); if (statSync(u).isDirectory()) { if (f !== '__pycache__') walk(new URL(`${f}/`, d)); } else if (f.endsWith('.py') && FIGURE.test(readFileSync(u, 'utf8').replace(/^\s*#.*$/gm, '')) && /capital gains?|\bSTT\b|stamp duty/i.test(readFileSync(u, 'utf8'))) found.push(f); } };
  walk(dir);
  assert.deepEqual(found, []);
});

// ── the same results as before ──────────────────────────────────────────────

/** lib/tax.ts as it was on 1 January 2027, before the table: the rates of that day, written out. */
function before(gains: Gain[], slab: number) {
  const sum = (f: (g: Gain) => boolean) => gains.reduce((s, g) => s + (f(g) ? g.gain : 0), 0), r2 = (x: number) => Math.round(x * 100) / 100;
  let shares = sum(g => g.term === 'short' && g.kind === 'equity'), slabbed = sum(g => g.term === 'short' && g.kind !== 'equity');
  let longShares = sum(g => g.term === 'long' && g.kind === 'equity'), longOther = sum(g => g.term === 'long' && g.kind !== 'equity');
  let lostShort = Math.max(0, -shares) + Math.max(0, -slabbed), lostLong = Math.max(0, -longShares) + Math.max(0, -longOther);
  [shares, slabbed, longShares, longOther] = [shares, slabbed, longShares, longOther].map(x => Math.max(0, x));
  const cut = (x: number, loss: number): [number, number] => { const n = Math.min(x, loss); return [x - n, loss - n]; };
  [longOther, lostLong] = cut(longOther, lostLong); [longShares, lostLong] = cut(longShares, lostLong);
  if (slab / 100 > 0.20) { [slabbed, lostShort] = cut(slabbed, lostShort); [shares, lostShort] = cut(shares, lostShort); } else { [shares, lostShort] = cut(shares, lostShort); [slabbed, lostShort] = cut(slabbed, lostShort); }
  [longOther, lostShort] = cut(longOther, lostShort); [longShares, lostShort] = cut(longShares, lostShort);
  const used = Math.min(longShares, 125_000);
  return { tax: r2((shares * 0.20 + slabbed * slab / 100 + (longOther + longShares - used) * 0.125) * 1.04), used: r2(used), carry: { short: r2(lostShort), long: r2(lostLong) } };
}
/** The same numbers on every run. */
function random(seed: number) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('5,000 random years of sales come to the tax they did before', () => {
  const next = random(20270201), day = '2026-12-22';
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  for (let i = 0; i < 5000; i++) {
    const slab = pick([0, 5, 10, 15, 20, 25, 30]);
    const gains: Gain[] = Array.from({ length: 1 + Math.floor(next() * 8) }, () => {
      const kind = pick(['equity', 'equity', 'debt', 'other'] as const), sold = `2026-${pick(['04', '07', '11'])}-1${Math.floor(next() * 9)}`, bought = `20${pick(['18', '22', '23', '24', '25'])}-0${1 + Math.floor(next() * 9)}-15`;
      return { kind, term: termOf(bought, sold, kind), gain: Math.round((next() - 0.35) * pick([2_000, 50_000, 600_000]) * 100) / 100, day: sold };
    });
    const was = before(gains, slab), is = yearTax(gains, slab, day);
    assert.ok(Math.abs(is.tax - was.tax) < 0.005, `${JSON.stringify(gains)} at ${slab}%: ${is.tax}, not ${was.tax}`);
    assert.deepEqual([is.exemptUsed, is.carry], [was.used, was.carry]);
  }
});

test('nothing to announce when no rule is waiting', () => {
  if (TABLE.length === 1) assert.deepEqual(changes('2000-01-01'), []);
  for (const c of changes('2000-01-01')) { assert.ok(c.lines.length, `the entry of ${c.from} changes something that can be put in words`); assert.match(changeText(c), /^From \d/); }
});
