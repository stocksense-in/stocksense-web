// What can be said about the Union Budget's effect on tax, before and after somebody has read it: the note under a figure, and the
// explainer under the lesson on taxes. Every sentence goes by the date and by lib/rules.ts, so nothing has to be taken down afterwards.
// The facts and their sources: docs/course-sources.md. Pure, tested in lib/budget.test.ts.
import { BUDGET } from './budget.ts';
import { CHECKED } from './rules.ts';
import { changes, changeText, type Change } from './rulesChanges.ts';
import { longDay, monthYear } from './rulesWords.ts';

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
    ? `${until}. The next Budget is expected on ${longDay(BUDGET.day)} and can change them, sometimes from that very day. Nothing for ${BUDGET.day.slice(0, 4)} is decided until the speech.`
    : `We checked these rules before the Budget of ${monthYear(BUDGET.day)}. It may have changed them, so check before you rely on the figure.`;
}

// ── the explainer ───────────────────────────────────────────────────────────

/** What earlier Budgets did to the tax on shares and funds, by when it began. */
export const PAST: { when: string; what: string }[] = [
  { when: 'October 2004', what: 'Gains on shares held for over a year became tax-free, and those sold earlier were taxed at 10%. A small tax on each trade, STT, began in their place.' },
  { when: '2008', what: 'The tax on gains within a year rose from 10% to 15%.' },
  { when: 'April 2018', what: 'Gains on shares held for over a year were taxed again: 10% of what came to more than ₹1 lakh in a year. Gains made up to 31 January 2018, the day before the speech, stayed free.' },
  { when: 'April 2020', what: 'Dividends began to count as income of the person who receives them. Before, the company paid a tax on them.' },
  { when: 'April 2023', what: 'Gains on bond funds bought since 1 April 2023 are taxed like income, however long they are held. It wasn’t in the speech: it was added weeks later, when Parliament passed the Bill.' },
  { when: '23 July 2024', what: 'The tax on gains within a year rose from 15% to 20%, and after a year from 10% to 12.5%. The part that is free each year rose from ₹1 lakh to ₹1.25 lakh. It held from the day of the speech.' },
  { when: 'February 2026', what: 'The rates on shares and funds stayed as they were. The tax on trades in futures and options was raised.' },
];
/** What the table says after this day isn't told in PAST, so the page adds it from the table. */
const PAST_TO = '2026-04-01';

/** Where things stand, for the top of the explainer. Until somebody has read the Budget, it never says what is in it. */
export function said(today: string, checked = CHECKED): { text: string; changes: Change[] } {
  const day = longDay(BUDGET.day), none = { changes: [] as Change[] };
  if (readSince(checked.on)) {
    const list = changes(PAST_TO);
    return { changes: list, text: list.length ? `The last Budget we have read is the one of ${day}. This is what changed for shares and funds:` : `We read the Budget of ${day}. It left the rates on this page as they were.` };
  }
  if (today < BUDGET.day) return { ...none, text: `The next one is ${BUDGET.official ? 'on' : 'expected on'} ${day}.${BUDGET.official ? '' : ' The day hasn’t been announced officially yet.'} Nothing for ${BUDGET.day.slice(0, 4)} is decided until the speech, so whatever you read before it is a guess. ${BUDGET.market}` };
  if (today === BUDGET.day) return { ...none, text: `${BUDGET.official ? 'It is today.' : 'It is expected today.'} Nothing is decided until the speech. The rates on this page are the ones from before it.` };
  return { ...none, text: `We haven’t yet checked what the Budget of ${monthYear(BUDGET.day)} changed. The rates on this page are the ones from before it, so look at the official papers before you rely on them.` };
}
