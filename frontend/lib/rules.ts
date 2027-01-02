// Every tax rate, tax-free amount, holding period and charge on buying and selling that the site uses, by the day it begins.
// A change is one new entry at the end of TABLE. A sale keeps the rules of its own day, so nothing older has to be touched.
// The sentences that quote these figures take them from here too (lib/rulesWords.ts, lib/rulesLessons.ts); the few that can't are listed in
// lib/rulesPins.ts, and a test fails when the table no longer bears them out. What to do on a Budget day: docs/budget-day.md.
// The sources are in docs/course-sources.md. Pure, no imports, tested in lib/rules.test.ts.

export interface Rules {
  // ── tax on a gain, by the day of the sale ──
  short: number;          // listed shares and equity funds, held no longer than `months.equity` (s. 196)
  long: number;           // the same, held longer (s. 198)
  longOther: number;      // everything else, held longer than `months.other` (s. 197)
  months: { equity: number; other: number }; // a gain is long-term when something was held for more than this many months
  monthsListed: number;   // the same for what isn't shares but trades on an exchange: gold, silver and foreign ETFs, and bond ETFs from before `debtFrom` (taxed by `longOther` after it)
  debtFrom: string;       // debt fund units bought from this day are always taxed at the slab rate (s. 76)
  oldCostBefore: string;  // something bought before this day can have a lower gain by an older rule, which isn't worked out here (s. 72)
  // ── by the financial year: what holds on its last day holds for all of it, as in 2024-25 ──
  exempt: number;         // ₹ of long-term gains on listed shares and equity funds that are free each year (s. 198)
  cess: number;           // health and education cess, on the tax
  slabs: number[];        // income tax rates, in %, lowest first
  carryYears: number;     // how long a loss can be carried forward (s. 111)
  advanceFrom: number;    // ₹ of tax in a year from which it is paid in parts during the year (s. 404)
  advanceBy: string[];    // the days by which a part of it is due, as MM-DD from June on
  elssYears: number;      // how long units of a tax-saving fund are locked in
  tdsFrom: number;        // ₹ of a year's interest at one bank from which it deducts tax (s. 393)
  tdsSenior: number;      // the same from age 60
  // ── charges, by the day of the trade: parts of its value, except `dp` ──
  stt: number;            // securities transaction tax on delivery trades, both ways: the one charge that can't be deducted (s. 72(3))
  sttSameDay: number;     // the same on shares sold the day they were bought, on the sale only
  sttFund: number;        // the same on units of a share fund sold back to the fund
  sttEtf: number;         // the same on selling units of an ETF of Indian shares on the exchange; buying them, and every other kind of ETF, is free of it
  stamp: number;          // stamp duty on buying shares to keep
  stampSameDay: number;   // the same on shares sold the day they were bought
  stampFund: number;      // the same on buying fund units
  gst: number;            // on the exchange charge and the SEBI fee
  exchange: number;       // NSE's charge, both ways
  sebi: number;           // SEBI's fee, both ways
  dp: number;             // ₹ for each company sold on a day, for taking its shares out of the demat account
}

export interface Entry {
  from: string;           // the first day of sale or trade it holds for
  why: string;            // what changed it, for whoever reads this next
  set: Partial<Rules>;    // only what changes; the rest stays as it was
}

const FIRST: Rules = {
  short: 0.20, long: 0.125, longOther: 0.125, months: { equity: 12, other: 24 }, monthsListed: 12, debtFrom: '2023-04-01', oldCostBefore: '2018-02-01',
  exempt: 125_000, cess: 0.04, slabs: [0, 5, 10, 15, 20, 25, 30], carryYears: 8, advanceFrom: 10_000, advanceBy: ['06-15', '09-15', '12-15', '03-15'], elssYears: 3, tdsFrom: 50_000, tdsSenior: 100_000,
  stt: 0.001, sttSameDay: 0.00025, sttFund: 0.00001, sttEtf: 0.00001, stamp: 0.00015, stampSameDay: 0.00003, stampFund: 0.00005,
  gst: 0.18, exchange: 0.0000297, sebi: 0.000001, dp: 15.93,
};

/** Oldest first. The first entry also answers for any day before it: nothing here was sold or traded earlier. */
export const TABLE: Entry[] = [
  { from: '2024-07-23', why: 'The Budget of 23 July 2024 set the rates on gains. The Income-tax Act 2025, in force since 1 April 2026, kept them.', set: FIRST },
  // A new rule goes here, for example: { from: '2099-04-01', why: 'The Budget of 1 February 2099', set: { short: 0.21 } },
];

/** When somebody last held the table against its sources, and the last day of the tax year they did it for. */
export const CHECKED = { on: '2027-01-01', to: '2027-03-31' };

// ── looking things up ───────────────────────────────────────────────────────

/** The table as full sets of rules, each with the day it begins. */
const PERIODS: (Rules & { from: string })[] = TABLE.reduce<(Rules & { from: string })[]>((all, e) => [...all, { ...(all[all.length - 1] ?? FIRST), ...e.set, from: e.from }], []);

/** The rules for a sale or a trade on this day (YYYY-MM-DD, in India). */
export function rulesOn(day: string): Rules & { from: string } {
  for (let i = PERIODS.length - 1; i > 0; i--) if (day >= PERIODS[i].from) return PERIODS[i];
  return PERIODS[0];
}
/** The day the rules after these begin, or null when none are known. */
export const nextFrom = (day: string): string | null => PERIODS.find((p, i) => i > 0 && p.from > day)?.from ?? null;

const IST_MS = 5.5 * 3_600_000;
/** The day in India at a moment. */
export const dayInIndia = (at: string | Date): string => new Date(new Date(at).getTime() + IST_MS).toISOString().slice(0, 10);

export const todayInIndia = (): string => dayInIndia(new Date());

export interface TaxYear { start: string; end: string; label: string }
/** The financial year (April to March) a day falls in: "2026-27". */
export function yearOf(day: string): TaxYear {
  const y = Number(day.slice(0, 4)) - (day.slice(5) < '04-01' ? 1 : 0);
  return { start: `${y}-04-01`, end: `${y + 1}-03-31`, label: `${y}-${String((y + 1) % 100).padStart(2, '0')}` };
}
/** What goes by the year: the tax-free amount, the cess and the slabs. */
export const rulesOfYear = (day: string): Rules => rulesOn(yearOf(day).end);

/** Every slab rate there has ever been here, so that one saved in a browser is still read. */
export const EVERY_SLAB: number[] = [...new Set(PERIODS.flatMap(p => p.slabs))].sort((a, b) => a - b);

/** The day the written words are for. next.config.ts sets it when the site is built, so that a page is the same on the server and in
 *  the browser. What is worked out goes by the day of the sale instead, so after a new rule begins the site has to be built again. */
export const TEXT_DAY: string = process.env.NEXT_PUBLIC_RULES_DAY || dayInIndia(new Date());
