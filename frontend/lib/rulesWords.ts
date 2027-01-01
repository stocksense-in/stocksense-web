// Figures of lib/rules.ts as they stand in a sentence. The {names} in the lessons are in lib/rulesLessons.ts, and what a change says in
// lib/rulesChanges.ts. Pure, no imports, tested in lib/rules.test.ts.

export const pct = (rate: number): string => `${+(rate * 100).toPrecision(6)}%`;
export const inr = (v: number): string => `₹${Math.round(v).toLocaleString('en-IN')}`;

const COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const count = (n: number): string => COUNT[n] ?? String(n);
/** "a year", "two years", "18 months". */
export const time = (months: number): string => (months === 12 ? 'a year' : months % 12 === 0 ? `${count(months / 12)} years` : `${months} months`);

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
};
/** "23 July 2024". */
export const longDay = (day: string, lang: 'en' | 'hi' = 'en'): string => `${Number(day.slice(8))} ${monthYear(day, lang)}`;
/** "April 2023". */
export const monthYear = (day: string, lang: 'en' | 'hi' = 'en'): string => `${MONTHS[lang][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

/** "15 June, September, December and March". */
export function dueDays(days: string[]): string {
  const same = days.every(d => d.slice(3) === days[0].slice(3)), words = days.map((d, i) => `${!same || i === 0 ? `${Number(d.slice(3))} ` : ''}${MONTHS.en[Number(d.slice(0, 2)) - 1]}`);
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
