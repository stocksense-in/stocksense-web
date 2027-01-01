// The Union Budget: the day it is expected, and what can be said about its effect on tax before and after somebody has read it.
// Every sentence here goes by the date and by lib/rules.ts, so nothing has to be taken down afterwards.
// On the day itself: docs/budget-day.md. The facts and their sources: docs/course-sources.md. Pure, tested in lib/budget.test.ts.
import { CHECKED } from './rules.ts';
import { changes, changeText, longDay, monthYear } from './rulesWords.ts';

/** `official` turns true when the government or Parliament has announced the day; until then it is only expected. */
export const BUDGET = { day: '2027-02-01', official: false };

/** Whether lib/rules.ts has been held against the Budget, which can only be said after it. */
export const readSince = (checked = CHECKED.on): boolean => checked >= BUDGET.day;

/** One note on how long the tax rules shown will hold, under a figure that depends on them. */
export function rulesNote(today: string, checked = CHECKED): string {
  const coming = changes(today).map(changeText).join(' ');
  if (coming) return coming;
  if (today > checked.to) return `We checked these rules for the tax year that ended on ${longDay(checked.to)}. A Budget may have changed them since, so check before you rely on the figure.`;
  const until = `These are the rules for a sale up to ${longDay(checked.to)}`;
  if (readSince(checked.on)) return `${until}, checked after the Budget of ${monthYear(BUDGET.day)}.`;
  return today < BUDGET.day
    ? `${until}. The next Budget is expected on ${longDay(BUDGET.day)} and can change them, sometimes from that very day. Nothing for 2027 is decided until the speech.`
    : `We checked these rules before the Budget of ${monthYear(BUDGET.day)}. It may have changed them, so check before you rely on the figure.`;
}
