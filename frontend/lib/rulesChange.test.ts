// node --test lib/rulesChange.test.ts
// A rehearsal of a Budget: a copy of lib/ gets two made-up entries in its table, nothing else is touched, and everything follows.
// The site never sees them. What is expected is worked out here by hand, from the made-up figures.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { rulesOn, TABLE } from './rules.ts';

const MARK = '  // A new rule goes here';
// One from the day of the speech, as in July 2024, and one from the next financial year.
const MADE_UP = `  { from: '2099-02-01', why: 'A made-up Budget, from the day of the speech', set: { short: 0.25, long: 0.15, exempt: 150_000, stt: 0.002, stampFund: 0.0001 } },
  { from: '2099-04-01', why: 'A made-up Budget, from the next financial year', set: { months: { equity: 18, other: 36 }, cess: 0.05, slabs: [0, 10, 20, 40], carryYears: 10, elssYears: 5, tdsFrom: 75_000 } },
`;

const dirs: string[] = [];
after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })));

/** The copy, with its words written for this day. */
async function site(day: string) {
  const dir = mkdtempSync(join(tmpdir(), 'rules-')), lib = join(dir, 'lib'); dirs.push(dir);
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  cpSync(fileURLToPath(new URL('.', import.meta.url)), lib, { recursive: true, filter: f => !/\.test\.ts$|fixtures/.test(f) });
  const at = join(lib, 'rules.ts'), text = readFileSync(at, 'utf8');
  assert.equal(text.split(MARK).length, 2, 'lib/rules.ts still says where a new rule goes');
  writeFileSync(at, text.replace(MARK, () => MADE_UP + MARK));
  const was = process.env.NEXT_PUBLIC_RULES_DAY;
  process.env.NEXT_PUBLIC_RULES_DAY = day; // read once, when lib/rules.ts is loaded
  const load = <T>(file: string) => import(pathToFileURL(join(lib, file)).href) as Promise<T>;
  try {
    return {
      rules: await load<typeof import('./rules')>('rules.ts'), words: await load<typeof import('./rulesWords')>('rulesWords.ts'), says: await load<typeof import('./rulesChanges')>('rulesChanges.ts'), pins: await load<typeof import('./rulesPins')>('rulesPins.ts'),
      tax: await load<typeof import('./tax')>('tax.ts'), sell: await load<typeof import('./sell')>('sell.ts'), book: await load<typeof import('./paperBook')>('paperBook.ts'), sip: await load<typeof import('./firstSip')>('firstSip.ts'),
      course: await load<typeof import('./course')>('course.ts'), hindi: await load<typeof import('./courseHindi')>('courseHindi.ts'), lang: await load<typeof import('./courseLang')>('courseLang.ts'), recall: await load<typeof import('./recallQuestions')>('recallQuestions.ts'),
      deposits: await load<typeof import('./deposits')>('deposits.ts'), checkup: await load<typeof import('./checkup')>('checkup.ts'), budget: await load<typeof import('./budgetSays')>('budgetSays.ts'),
    };
  } finally { if (was === undefined) delete process.env.NEXT_PUBLIC_RULES_DAY; else process.env.NEXT_PUBLIC_RULES_DAY = was; }
}
const before = await site('2099-01-10'), later = await site('2099-04-02');
const old = rulesOn(TABLE[TABLE.length - 1].from), r2 = (x: number) => Math.round(x * 100) / 100;
const { tax, sell, book } = before;

test('a sale keeps the rules of its own day', () => {
  const gain = (day: string) => tax.yearTax([{ kind: 'equity', term: 'short', gain: 100_000, day }], 30, '2099-03-01').tax;
  assert.equal(gain('2099-01-31'), r2(100_000 * old.short * (1 + old.cess)));
  assert.equal(gain('2099-02-01'), r2(100_000 * 0.25 * (1 + old.cess)));
  assert.equal(tax.yearTax([{ kind: 'equity', term: 'short', gain: 100_000, day: '2099-04-01' }], 40, '2099-04-01').tax, r2(100_000 * 0.25 * 1.05));
});

test('two rates in one year: each on its own sales, one tax-free amount for all of it, losses first where they save most', () => {
  const g = (term: 'short' | 'long', gain: number, day: string) => ({ kind: 'equity' as const, term, gain, day });
  const y = tax.yearTax([g('short', 50_000, '2098-11-02'), g('short', 50_000, '2099-02-10'), g('long', 100_000, '2098-06-01'), g('long', 200_000, '2099-03-01')], 30, '2099-03-15');
  // free: 1,50,000, all of it from the gains taxed at 15%
  assert.equal(y.exemptUsed, 150_000);
  assert.equal(y.tax, r2((50_000 * old.short + 50_000 * 0.25 + 100_000 * old.long + 50_000 * 0.15) * (1 + old.cess)));
  const lost = tax.yearTax([g('short', 50_000, '2098-11-02'), g('short', 50_000, '2099-02-10'), g('short', -0, '2099-02-10'), { kind: 'debt', term: 'short', gain: -20_000, day: '2098-12-01' }], 10, '2099-03-15');
  assert.equal(lost.tax, r2((50_000 * old.short + 30_000 * 0.25) * (1 + old.cess)));
});

test('a longer holding period moves the day a sale becomes long-term, for sales after it begins', () => {
  assert.equal(tax.termOf('2098-01-10', '2099-03-31', 'equity'), 'long');  // 14 months
  assert.equal(tax.termOf('2098-01-10', '2099-04-01', 'equity'), 'short');
  assert.equal(tax.longFrom('2098-03-15', 'equity', '2099-01-10'), '2099-03-16');
  assert.equal(tax.longFrom('2098-06-10', 'equity', '2099-01-10'), '2099-12-11'); // a year would end in June, when 18 months are asked
});

test('the bill for a sale, its charges and what waiting would change', () => {
  const ask = (today: string) => ({ kind: 'equity' as const, buys: [{ day: '2098-06-10', qty: 100, price: 1000 }], qty: 100, price: 2000, today, slab: 30, earlier: [], load: null, charges: (v: number, d: string) => book.charges('SELL', v, d).total });
  const jan = sell.bill(ask('2099-01-31'))!, feb = sell.bill(ask('2099-02-01'))!;
  assert.equal(r2(feb.charges - jan.charges), r2(200_000 * (0.002 - old.stt)));
  assert.equal(jan.gain, feb.gain); // STT never counts against the gain, at either rate
  assert.equal(jan.tax, r2(jan.gain * old.short * (1 + old.cess))); assert.equal(feb.tax, r2(feb.gain * 0.25 * (1 + old.cess)));
  const wait = jan.sale.waits[0];
  assert.equal(wait.from, '2099-12-11'); // not June: by then 18 months are asked
  assert.equal(wait.saving, r2(jan.tax)); // under the new tax-free amount
  assert.equal(book.charges('BUY', 100_000, '2099-02-01').stt, 200);
  assert.equal(before.sip.buys(100_000, 10, '2099-02-01').stamp, 10);
});

test('slabs, tax-saving funds and the year’s interest', () => {
  assert.deepEqual(tax.slabsOn('2099-01-10'), old.slabs); assert.deepEqual(tax.slabsOn('2099-04-01'), [0, 10, 20, 40]);
  assert.equal(later.tax.DEFAULT_SLAB, 40);
  assert.ok(later.rules.EVERY_SLAB.includes(30), 'a slab saved before is still read');
  const buys = [{ day: '2096-01-05', qty: 10, price: 50 }];
  assert.equal(sell.unlocked(buys, '2099-03-31').qty, 10); assert.equal(sell.unlocked(buys, '2099-04-01').next, '2101-01-05');
  assert.equal(before.deposits.FACTS.tdsFrom, before.words.inr(old.tdsFrom)); assert.equal(later.deposits.FACTS.tdsFrom, '₹75,000');
});

const lesson = (s: typeof before, id: string) => JSON.stringify(s.course.LESSONS.concat(s.course.AFTER_LESSONS).find(l => l.id === id));
test('the lessons and their questions say the new figures, in both languages, once the rule holds', () => {
  const was = lesson(before, 'taxes'), now = lesson(later, 'taxes'), hindi = JSON.stringify(later.hindi.HINDI.taxes);
  assert.ok(was.includes(`within ${old.months.equity} months of buying them, the gain is taxed at ${before.words.pct(old.short)}`));
  assert.match(now, /within 18 months of buying them, the gain is taxed at 25%/); assert.match(now, /the first ₹1\.5 lakh/); assert.match(now, /an extra 5% of the tax/); assert.match(now, /up to 10 years/);
  assert.match(now, /the tax is ₹7,500 \(25%\)/); assert.match(now, /from 1 April 2099/);
  assert.match(hindi, /25% टैक्स/); assert.match(hindi, /₹1\.5 लाख/); assert.match(hindi, /18 महीने/); assert.match(hindi, /1 अप्रैल 2099 से/);
  for (const text of [now, hindi]) for (const gone of [old.short, old.long].map(before.words.pct)) assert.ok(!text.includes(` ${gone}`), gone);
  assert.match(lesson(later, 'selling'), /the tax is 25%, or ₹10,000, plus cess/);
  assert.match(JSON.stringify(later.recall.RECALL.taxes), /The first ₹1,50,000 of long-term gains is tax-free\. 15% of the other ₹75,000 is ₹11,250/);
});

test('the Hindi still counts as the translation of the English, with the same figures', () => {
  const s = later, charges = { en: s.course.chargesExplained(s.book.CHARGES), hi: s.hindi.chargesInHindi(s.book.CHARGES) };
  assert.equal(s.lang.hindiNotReady(s.lang.pairUp(s.course.LESSONS, s.course.lessonsOn(s.hindi.TRANSLATED_ON), s.hindi.HINDI, s.course.tryOf, charges)), null);
  assert.match(charges.en.join(), /0\.2%/);
});

test('the sentences that can’t follow by themselves are found, and no others', () => {
  const fails = (day: string) => before.pins.PINS.filter(p => !p.holds(before.rules.rulesOn(day))).map(p => p.text);
  assert.deepEqual(fails('2099-01-31'), before.pins.PINS.filter(p => !p.holds(old)).map(p => p.text));
  assert.ok(fails('2099-02-01').some(t => t.includes('when the Union Budget changed them'))); // the history of the rates
  assert.ok(!fails('2099-02-01').some(t => t.includes('within a year')));
  for (const part of ['within a year', 'एक साल के अंदर', 'Sold after 8 months', 'lock your money in for three years', 'he pays 30% tax']) assert.ok(fails('2099-04-01').some(t => t.includes(part)), part);
});

test('the change is told before it begins, and in words', () => {
  const note = before.budget.rulesNote('2099-01-10');
  assert.ok(note.includes(`From 1 February 2099: tax on a gain from shares and share funds, sold early: 25% (${before.words.pct(old.short)} until then)`), note);
  assert.match(note, /From 1 April 2099: held for long means: more than 18 months/);
  assert.match(later.checkup.leavingCost({ holding: 'fund', gain: 1_000, kind: 'debt', range: null })!, new RegExp(`since ${before.words.monthYear(old.debtFrom)}`));
  assert.equal(before.says.changes('2099-04-01').length, 0);
});
