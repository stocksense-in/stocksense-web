// "Why not a fixed deposit?": the comparison shown under a plan that is mostly bonds or cash, on Money to invest and
// A goal. The words live here once. Every fact has its source in docs/course-sources.md: change both together.
import type { Mix } from './goals';
import { rulesOn, TEXT_DAY } from './rules.ts';
import { inr, longDay } from './rulesWords.ts';

const r = rulesOn(TEXT_DAY);

/** What the answers rest on. Tax comes from lib/rules.ts. */
export const FACTS = {
  checked: '2026-12-26',
  insured: '₹5 lakh',       // for each person at each bank, interest included (DICGC)
  mustAllow: '₹1 crore',    // banks have to let people out of ordinary deposits up to this (RBI)
  tdsFrom: inr(r.tdsFrom),     // a year's interest at one bank, before it deducts tax (s. 393)
  tdsSenior: r.tdsSenior === 100_000 ? '₹1 lakh' : inr(r.tdsSenior), // the same from age 60
  slabSince: longDay(r.debtFrom), // units of bond funds bought from this day are taxed at the slab rate (s. 76)
};

/** Worth asking when more than half of the money is lent out rather than in shares or gold. */
export const asksDeposit = (held: Mix): boolean => held.debt > 0.5 + 1e-6;

export const ASK = 'Why not a fixed deposit?';

export interface Compared { q: string; deposit: string; fund: string }

export const COMPARED: Compared[] = [
  {
    q: 'What it is',
    deposit: 'You lend to a bank for a set time, usually at a rate fixed on the first day.',
    fund: 'Your money is pooled with other people’s and lent to governments, banks and companies. The return isn’t fixed.',
  },
  {
    q: 'Can the value fall?',
    deposit: 'No. You get your money and the interest you were promised, unless the bank fails.',
    fund: 'Yes. It can dip when interest rates rise, and drop when a borrower doesn’t pay.',
  },
  {
    q: 'Is it insured?',
    deposit: `Yes, up to ${FACTS.insured} for each person at each bank, interest included. All branches of a bank count as one. Deposits with finance companies aren’t insured.`,
    fund: 'No.',
  },
  {
    q: 'Taking it out early',
    deposit: `Banks have to allow it for ordinary deposits of up to ${FACTS.mustAllow}. You get the rate for the time it stayed, not the one you signed up for, and there may be a penalty. Ask before you open it.`,
    fund: 'Any working day. The money comes within three working days. Some funds charge a fee for leaving early.',
  },
  {
    q: 'Tax',
    deposit: `The interest is added to your income and taxed at your slab rate. The bank takes part of that tax first (TDS) once a year’s interest passes ${FACTS.tdsFrom}, or ${FACTS.tdsSenior} from age 60.`,
    fund: `If you bought since ${FACTS.slabSince}, the gain is taxed at your slab rate too, however long you hold. It falls due when you sell. This is for funds with more than 65% in bonds.`,
  },
];

/** The answer in a few lines, before the table and after it. `bonds` is the yearly rate the plan's sums use for them. */
export const answer = (held: Mix, bonds: number): { first: string; choose: string; rate: string } => ({
  first: `A deposit is a fine choice for many people. ${held.debt > 0.995 ? 'This plan uses' : 'For its steady part, this plan uses'} funds that lend money (bond and liquid funds). A deposit can do the same job, and you can use both.`,
  choose: 'A deposit suits you if you know the day you need the money, it ends before then, and you want to know the amount. A fund suits you if the day may move. Prices can rise faster than either.',
  rate: `Our sums take bonds to grow ${Math.round(bonds * 100)}% a year. That is an estimate, and a deposit’s rate is a promise. Look up what your own bank pays today before you compare them.`,
});
