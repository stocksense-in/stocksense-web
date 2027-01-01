// The sentences that speak of a tax rule or a charge without taking it from lib/rules.ts: a worked example that only makes sense
// between certain amounts, or words such as "within a year" that no figure can be put into. Each says what has to be true for it.
//
// lib/rules.test.ts fails when a rule in the table, today's or one still to begin, makes a sentence here untrue, and when it finds a
// tax figure in a page that is neither from the table nor listed here. To answer a failure: rewrite the sentence, so that it
// is true before and after the new rule or takes its figure from the table, and change or remove its line here. If it can only be
// rewritten once the rule has begun, set `until` to that day; the test then waits for it. Used by the tests only.
import type { Rules } from './rules';

export interface Pin {
  file: string;
  text: string;                      // a part of the sentence, as it is written in the file
  needs: string;                     // in words, for whoever reads the failure
  holds: (r: Rules) => boolean;
  until?: string;                    // from this day on it has to be rewritten
}

const aYear = (r: Rules) => r.months.equity === 12, locked = (r: Rules) => r.elssYears === 3, budget2024 = (r: Rules) => r.short === 0.20 && r.long === 0.125 && r.exempt === 125_000 && aYear(r);
const COURSE = 'lib/course.ts', HINDI = 'lib/courseHindi.ts', RECALL = 'lib/recallQuestions.ts';

export const PINS: Pin[] = [
  // the history of the rates in the tax lesson
  { file: COURSE, text: 'sold on or after 23 July 2024, when the Union Budget changed them. The new Income-tax Act, in force since 1 April 2026, kept them.', needs: 'the rates of July 2024 are still the ones in force', holds: budget2024 },
  { file: HINDI, text: '23 जुलाई 2024 को या उसके बाद बेचा गया हो। उसी दिन केंद्रीय बजट ने ये दरें बदली थीं। नए Income-tax Act ने, जो 1 अप्रैल 2026 से लागू है, इन्हें वैसा ही रखा।', needs: 'the rates of July 2024 are still the ones in force', holds: budget2024 },

  // examples in the tax lesson: a gain of ₹30,000 after 8 and after 14 months, one of ₹1,00,000, a question on 10 months
  { file: COURSE, text: 'Sold after 8 months, the ₹30,000 gain is short-term', needs: 'a year or so separates short from long, and ₹30,000 is under the tax-free amount', holds: r => r.months.equity >= 8 && r.months.equity < 14 && r.exempt >= 30_000 },
  { file: HINDI, text: '8 महीने बाद बेचे, तो ₹30,000 का मुनाफ़ा short-term है', needs: 'a year or so separates short from long, and ₹30,000 is under the tax-free amount', holds: r => r.months.equity >= 8 && r.months.equity < 14 && r.exempt >= 30_000 },
  { file: COURSE, text: 'you sell listed shares after 10 months at a ₹20,000 gain', needs: '10 months is short-term, and the two rates differ', holds: r => r.months.equity >= 10 && r.short !== r.long },
  { file: HINDI, text: 'आप listed शेयर 10 महीने बाद ₹20,000 के मुनाफ़े पर बेचते हैं', needs: '10 months is short-term, and the two rates differ', holds: r => r.months.equity >= 10 && r.short !== r.long },
  { file: COURSE, text: 'Your only long-term gain from shares this financial year is ₹1,00,000', needs: '₹1,00,000 is under the tax-free amount', holds: r => r.exempt >= 100_000 },
  { file: HINDI, text: 'सिर्फ़ एक long-term मुनाफ़ा हुआ है, ₹1,00,000 का', needs: '₹1,00,000 is under the tax-free amount', holds: r => r.exempt >= 100_000 },
  { file: COURSE, text: "{ text: 'More than 3 years' },\n          { text: 'More than 1 month' }", needs: 'the wrong answers stay wrong: not 1 month, not 3 years', holds: r => r.months.equity !== 1 && r.months.equity !== 36 },
  { file: HINDI, text: "{ text: '3 साल से ज़्यादा' },\n          { text: '1 महीने से ज़्यादा' }", needs: 'the wrong answers stay wrong: not 1 month, not 3 years', holds: r => r.months.equity !== 1 && r.months.equity !== 36 },

  // examples in the lesson on selling and in the questions after some days
  { file: COURSE, text: 'Say you have a ₹40,000 gain on listed shares', needs: '₹40,000 is under the tax-free amount', holds: r => r.exempt >= 40_000 },
  { file: COURSE, text: 'You sell listed shares after 9 months at a gain of ₹15,000', needs: '9 months is short-term, ₹15,000 is under the tax-free amount, and the two rates differ', holds: r => r.months.equity >= 9 && r.exempt >= 15_000 && r.short !== r.long },
  { file: RECALL, text: 'You sell listed shares after three years and gain ₹2,25,000', needs: 'three years is long-term, a part of ₹2,25,000 is taxed, and the three answers differ', holds: r => r.months.equity < 36 && r.exempt < 225_000 && r.exempt > 0 && r.short !== r.long },
  { file: RECALL, text: 'You bought listed shares on 10 March 2026, and they are up ₹60,000', needs: 'a year separates short from long, ₹60,000 is under the tax-free amount, and the two rates differ', holds: r => aYear(r) && r.exempt >= 60_000 && r.short !== r.long },

  // "a year" in words
  { file: COURSE, text: 'selling within a year means short-term tax', needs: 'a year separates short from long', holds: aYear },
  { file: HINDI, text: 'एक साल के अंदर बेचने पर short-term टैक्स लगता है', needs: 'a year separates short from long', holds: aYear },
  { file: RECALL, text: 'gains sold within a year are taxed as short-term', needs: 'a year separates short from long', holds: aYear },

  // "three years" in words
  { file: COURSE, text: 'lock your money in for three years', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: COURSE, text: 'ELSS locks money in for three years', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: COURSE, text: 'An ELSS fund locks your money in for three years', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: COURSE, text: 'ELSS units can’t be moved until three years after each was bought', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: HINDI, text: 'ELSS फ़ंड में पैसा तीन साल के लिए बँध जाता है', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: HINDI, text: 'ELSS में पैसा तीन साल के लिए बँध जाता है', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: RECALL, text: 'ELSS units can’t be moved until three years after each was bought', needs: 'ELSS units are locked in for three years', holds: locked },
  { file: RECALL, text: 'Each purchase has three years of its own', needs: 'ELSS units are locked in for three years', holds: locked },

  // others
  { file: RECALL, text: 'he pays 30% tax on the interest', needs: 'there is a 30% slab', holds: r => r.slabs.includes(30) },
  { file: 'lib/goals.ts', text: 'Low risk and taxed like equity, which helps if you are in a high tax bracket', needs: 'shares are taxed less than income at the top rate', holds: r => Math.max(r.short, r.long) < Math.max(...r.slabs) / 100 },
  { file: 'lib/sell.ts', text: "LONG_AGO = '2018-02-01'", needs: 'the older rule for the cost is for what was bought before 1 February 2018', holds: r => r.oldCostBefore === '2018-02-01' },
];
