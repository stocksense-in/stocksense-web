// The Union Budget in the calendar: the day it is expected, and the words beside it. What it has changed and may change is in
// lib/budgetSays.ts, apart, so that a company's page doesn't load it for its dates.
// On the day itself: docs/budget-day.md. Pure, tested in lib/budget.test.ts.
import type { CalendarEvent } from './api';
import { longDay } from './rulesWords.ts';

/** `official` turns true when the government or Parliament has announced the day; until then it is only expected. `market`: whether the
 *  exchange is open that day. After a Budget has been read, and its rules are in the table, this moves on to the next one in January. */
export const BUDGET = {
  day: '2027-02-01', official: false,
  market: '1 February is a Monday and isn’t on NSE’s list of holidays, so shares should trade as on any other day.',
};

/** The explainer, under the lesson on taxes. */
export const BUDGET_HREF = '/course/taxes#budget';

const DAY_MS = 86_400_000, daysTo = (day: string, from: string) => Math.round((Date.parse(day) - Date.parse(from)) / DAY_MS);

/** The Budget as an entry of the calendar, from 60 days before, as far as the calendar looks ahead, until the day. */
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
