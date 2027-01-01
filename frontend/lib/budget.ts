// The Union Budget: the day it is expected, and what can be said about its effect on tax before and after somebody has read it.
// Every sentence here goes by the date and by lib/rules.ts, so nothing has to be taken down afterwards.
// On the day itself: docs/budget-day.md. The facts and their sources: docs/course-sources.md. Pure, tested in lib/budget.test.ts.
import type { CalendarEvent } from './api';
import { CHECKED } from './rules.ts';
import { changes, changeText, longDay, monthYear, type Change } from './rulesWords.ts';

/** `official` turns true when the government or Parliament has announced the day; until then it is only expected. `market`: whether the
 *  exchange is open that day. After a Budget has been read, and its rules are in the table, this moves on to the next one in January. */
export const BUDGET = {
  day: '2027-02-01', official: false,
  market: '1 February is a Monday and isn’t on NSE’s list of holidays, so shares should trade as on any other day.',
};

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

// ── the explainer under the lesson on taxes ─────────────────────────────────

export const BUDGET_HREF = '/course/taxes#budget';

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
  if (today < BUDGET.day) return { ...none, text: `The next one is ${BUDGET.official ? 'on' : 'expected on'} ${day}.${BUDGET.official ? '' : ' The day hasn’t been announced officially yet.'} Nothing for 2027 is decided until the speech, so whatever you read before it is a guess. ${BUDGET.market}` };
  if (today === BUDGET.day) return { ...none, text: `${BUDGET.official ? 'It is today.' : 'It is expected today.'} Nothing is decided until the speech. The rates on this page are the ones from before it.` };
  return { ...none, text: `We haven’t yet checked what the Budget of ${monthYear(BUDGET.day)} changed. The rates on this page are the ones from before it, so look at the official papers before you rely on them.` };
}

const DAY_MS = 86_400_000, daysTo = (day: string, from: string) => Math.round((Date.parse(day) - Date.parse(from)) / DAY_MS);

/** The Budget as an entry of the calendar, from 60 days before until a week after, like the calendar's own. */
export function budgetEvent(today: string): CalendarEvent | null {
  const away = daysTo(BUDGET.day, today);
  if (away < 0 || away > 60) return null;
  return { date: BUDGET.day, kind: 'budget', symbol: null, company: 'Union Budget', amount: null, last_day: null, confirmed: BUDGET.official, source_url: null, known: false,
    detail: 'The finance minister presents the government’s plan for the year from April. Tax rules can change with it, for shares and funds too, sometimes from the same day. Nothing is decided until the speech.' };
}
/** The words before the link in the calendar's card: from five weeks before the day until two weeks after. */
export function budgetLine(today: string): string | null {
  const away = daysTo(BUDGET.day, today);
  return away > 35 || away < -14 ? null : away > 0 ? `The Union Budget is ${BUDGET.official ? '' : 'expected '}on ${longDay(BUDGET.day)}.` : away === 0 ? `The Union Budget is ${BUDGET.official ? '' : 'expected '}today.` : `The Union Budget was due on ${longDay(BUDGET.day)}.`;
}
