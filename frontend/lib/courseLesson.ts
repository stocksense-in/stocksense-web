// What the pages of the course need besides the texts: the two courses as lists, and what is worked out from one lesson. The lessons
// themselves are in lib/course.ts, 19 kB that the server reads to hand each page its own one (app/course/[lesson]/page.tsx).
// lib/course.ts passes all of this on, and lib/course.test.ts tests it there.
import { AFTER_OUTLINE, START_OUTLINE, type Outline } from './courseOutline.ts';
import type { Page } from './types';

export interface QuizOption { text: string; correct?: true }
export interface Question { q: string; options: QuizOption[]; why: string }
export interface CourseLink { label: string; page: Page; /** What else goes in the address, such as a tab. */ query?: string }
export interface LessonGroup { title: string; ids: string[] }

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  body: string[];
  takeaway: string;
  quiz: Question[];
  tryIt: CourseLink;          // the one thing to go and do after the lesson
  links?: CourseLink[];       // pages to read more on
  charges?: true;             // show the charges on a delivery trade (lesson 4)
  words?: string;             // what else search should find it by
}

export const GROUPS: LessonGroup[] = [
  { title: 'Get ready', ids: ['why-invest', 'options', 'demat'] },
  { title: 'Buy your first share', ids: ['buying', 'reading', 'sizing'] },
  { title: 'Keep going', ids: ['sips', 'mistakes', 'taxes'] },
];
export const AFTER_GROUPS: LessonGroup[] = [
  { title: 'Look after what you own', ids: ['results', 'checking', 'selling'] },
  { title: 'Choose with more care', ids: ['choosing-fund', 'regular-direct', 'small-companies', 'ipos'] },
  { title: 'Protect yourself', ids: ['tips'] },
];

/** A course by the names of its lessons, in groups. */
export interface CourseList extends Outline { groups: LessonGroup[] }
export const START_LIST: CourseList = { ...START_OUTLINE, groups: GROUPS };
export const AFTER_LIST: CourseList = { ...AFTER_OUTLINE, groups: AFTER_GROUPS };
export const LISTS = [START_LIST, AFTER_LIST];

/** The course a lesson is in, by the lesson's id. */
export const listOf = (id: string): CourseList => LISTS.find(c => c.lessons.some(l => l.id === id)) ?? START_LIST;
/** Its place in its own course: 1 for the first lesson. */
export const placeOf = (id: string): number => listOf(id).lessons.findIndex(l => l.id === id) + 1;

/** What the "Try it" button says for the page a lesson sends people to. */
export const TRY_LABEL: Partial<Record<Page, string>> = {
  profile: 'Open My profile', invest: 'Make a plan', analysis: 'Open a company', paper: 'Open Practice', screener: 'Open the filters', goals: 'Plan a goal',
  checkup: 'Open What I own', funds: 'Open the funds', premium: 'See the companies', ipo: 'See the IPOs',
};

/** What the new look asks for where the classic line names a page by its old name, or asks for a trade that nobody
 *  needs to make in order to learn the thing. */
const TRY: Record<string, CourseLink> = {
  'why-invest': { label: 'Answer five questions about your own money, all at once or a little each month, and see a first plan. You can change it later', page: 'invest' },
  buying: { label: 'Fill in a practice order and read its charges. Place it only if you want to', page: 'paper' },
  reading: { label: 'Open a company, find these six numbers, and finish the two sentences about it', page: 'analysis' },
  sizing: { label: 'Start a practice order, change the number of shares, and watch how much of your money it would be. You don’t have to place it', page: 'paper' },
  mistakes: { label: 'In Practice, write down why you own each company. If the only reason is a tip or a rising price, that’s worth knowing', page: 'paper' },
  taxes: { label: 'In Practice, press Sell on a company and read what you’d keep after charges and tax. You don’t have to sell it', page: 'paper' },
};
export const tryOf = (l: Lesson): CourseLink => TRY[l.id] ?? l.tryIt;

/** A paragraph's opening term ("Fixed deposits (FDs):") apart from the rest, so it can stand out. */
export function splitLead(text: string): [lead: string, rest: string] {
  const m = /^[^.:]{3,45}:(?= )/.exec(text);
  return m ? [m[0], text.slice(m[0].length)] : ['', text];
}

/** Goes on the link to a page a lesson sends people to, for the way back. */
export const fromLessonQuery = (id: string, more?: string) => `?from=course&lesson=${id}${more ? `&${more}` : ''}`;

// ── Quiz ──

/** Correct answers, given the index chosen for each question (null for unanswered). */
export function score(lesson: Lesson, answers: (number | null)[]): number {
  return lesson.quiz.reduce((n, q, i) => {
    const a = answers[i];
    return n + (a != null && q.options[a]?.correct ? 1 : 0);
  }, 0);
}

// ── Charges (lesson 4), from the rates the Paper Trading simulator uses ──

export interface ChargeRates { stt: number; exchange: number; sebi: number; stamp: number; gst: number; dp: number }

const pct = (rate: number) => `${+(rate * 100).toPrecision(6)}%`;

/** One plain line per charge on an equity delivery trade, with its rate. */
export function chargesExplained(r: ChargeRates): string[] {
  return [
    `Securities transaction tax (STT): ${pct(r.stt)} of the trade value, on both the buy and the sell.`,
    `Stamp duty: ${pct(r.stamp)} of the value, on the buy only.`,
    `Exchange transaction charge: ${pct(r.exchange)} of the value, both ways.`,
    `SEBI turnover fee: ${pct(r.sebi)} of the value, both ways.`,
    `GST: ${pct(r.gst)} on the exchange charge and SEBI fee (and on brokerage, if your broker charges any).`,
    `Depository (DP) charge: ₹${r.dp.toFixed(2)} for each stock you sell on a day, whatever the amount, so it weighs most on small sales: about ${(100 * r.dp / 2000).toFixed(1)}% of a ₹2,000 sale.`,
  ];
}
