// node --test lib/budget.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BUDGET, BUDGET_HREF, budgetEvent, budgetLine } from './budget.ts';
import { PAST, readSince, rulesNote, said } from './budgetSays.ts';
import { CALENDAR_LABEL, icsFor } from './calendar.ts';
import { lessonById } from './course.ts';
import { longDay } from './rulesWords.ts';

const DAY = longDay(BUDGET.day), plus = (n: number) => new Date(Date.parse(BUDGET.day) + n * 86_400_000).toISOString().slice(0, 10);
const unread = { on: plus(-30), to: '2027-03-31' }, read = { on: plus(1), to: '2028-03-31' };

test('until somebody has read the Budget, nothing says what is in it', () => {
  assert.equal(readSince(unread.on), false); assert.equal(readSince(read.on), true);
  const early = said(plus(-20), unread).text;
  assert.ok(early.includes(DAY)); assert.match(early, /Nothing for 2027 is decided until the speech/);
  if (!BUDGET.official) { assert.match(early, /expected on .*hasn’t been announced officially/); assert.match(said(BUDGET.day, unread).text, /expected today/); }
  assert.match(said(plus(1), unread).text, /haven’t yet checked/);
  for (const n of [-20, 0, 1, 40]) assert.deepEqual(said(plus(n), unread).changes, []);
});

test('once it has been read, the page says what changed, or that nothing did', () => {
  const s = said(plus(2), read);
  assert.ok(s.text.includes(DAY));
  assert.match(s.text, s.changes.length ? /This is what changed/ : /left the rates on this page as they were/);
});

test('the note under a figure follows the day', () => {
  const now = (day: string, c = unread) => rulesNote(day, c);
  assert.match(now(plus(-20)), /^These are the rules for a sale up to 31 March 2027\. The next Budget is expected on 1 February 2027 and can change them/);
  assert.match(now(plus(9)), /before the Budget of February 2027\. It may have changed them/);
  assert.match(now('2027-04-01'), /ended on 31 March 2027/);
  assert.match(now(plus(9), read), /up to 31 March 2028, checked after the Budget of February 2027\.$/);
});

test('it is in the calendar from 60 days before, as expected until it is official', () => {
  assert.equal(budgetEvent(plus(-61)), null); assert.equal(budgetEvent(plus(1)), null);
  const e = budgetEvent(plus(-60))!;
  assert.equal(e.date, BUDGET.day); assert.equal(e.confirmed, BUDGET.official); assert.ok(CALENDAR_LABEL[e.kind]);
  assert.match(icsFor(e), new RegExp(`SUMMARY:Union Budget: tax rules can change\\r\\n[\\s\\S]*STATUS:${BUDGET.official ? 'CONFIRMED' : 'TENTATIVE'}`));
  assert.equal(budgetLine(plus(-36)), null); assert.equal(budgetLine(plus(15)), null);
  assert.ok(budgetLine(plus(-10))!.includes(DAY)); assert.match(budgetLine(BUDGET.day)!, /today/); assert.match(budgetLine(plus(3))!, /was due on/);
});

test('the link leads to the lesson that has it, and the words promise and advise nothing', () => {
  assert.ok(lessonById(BUDGET_HREF.match(/^\/course\/(\w+)#budget$/)![1]));
  const words = PAST.map(p => p.what).join(' ') + readFileSync(new URL('../components/next/pages/course/BudgetDay.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(words, /\b(will (rise|fall|go up|go down)|best|recommend\w*|should (buy|sell)|likely to|rumou?rs?)\b/i);
  assert.match(words, /says nothing about the next one/);
});
