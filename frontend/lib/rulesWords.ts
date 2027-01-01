// The rules of lib/rules.ts in words: figures for sentences, the {names} in the lessons, and what a change says in plain language.
// Pure, tested in lib/rules.test.ts.
import { rulesOn, TABLE, TEXT_DAY, type Rules } from './rules.ts';

export const pct = (rate: number): string => `${+(rate * 100).toPrecision(6)}%`;
export const inr = (v: number): string => `₹${Math.round(v).toLocaleString('en-IN')}`;
/** "1.25" for ₹1,25,000. */
const lakh = (v: number): string => String(+(v / 100_000).toFixed(4));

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

/** The day the rates on gains from shares last changed, as of a day. */
export function ratesSince(day: string): string {
  const now = rulesOn(day);
  let since = now.from;
  for (const e of [...TABLE].reverse()) {
    if (e.from > day) continue;
    const r = rulesOn(e.from);
    if (r.short !== now.short || r.long !== now.long || r.exempt !== now.exempt || r.months.equity !== now.months.equity) break;
    since = e.from;
  }
  return since;
}

/** What the lessons can say with {name}. The last group is the worked examples: the sums are done here, never typed. */
export function wordsOn(day: string, lang: 'en' | 'hi' = 'en'): Record<string, string> {
  const r = rulesOn(day), over = (gain: number) => Math.max(0, gain - r.exempt);
  return {
    short: pct(r.short), long: pct(r.long), cess: pct(r.cess), free: inr(r.exempt), freeLakh: lakh(r.exempt),
    months: String(r.months.equity), carry: String(r.carryYears), since: longDay(ratesSince(day), lang),
    // the tax lesson: a gain of ₹30,000; its questions after some days: ₹2,25,000 after three years, and ₹60,000 before and after a year
    short30k: inr(30_000 * r.short), short225k: inr(225_000 * r.short), long225k: inr(225_000 * r.long), rest225k: inr(over(225_000)), due225k: inr(over(225_000) * r.long),
    short60k: inr(60_000 * r.short), less60k: inr(60_000 * r.short - over(60_000) * r.long), rates60k: inr(60_000 * (r.short - r.long)),
    // the selling lesson: gains of ₹40,000 and ₹15,000
    short40k: inr(40_000 * r.short), short15k: inr(15_000 * r.short), long15k: inr(15_000 * r.long),
  };
}

/** Puts the figures into every sentence of something made of texts. A name nobody knows is a mistake in the text. */
export function withRules<T>(value: T, day: string = TEXT_DAY, lang: 'en' | 'hi' = 'en'): T {
  const words = wordsOn(day, lang);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.replace(/\{(\w+)\}/g, (_, name: string) => { if (!(name in words)) throw new Error(`No rule is called {${name}}`); return words[name]; });
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

// ── what a new entry changes ────────────────────────────────────────────────

const over = (p: string) => `${p} of the value`;
const SAY: { [K in keyof Rules]?: (r: Rules) => [what: string, value: string] } = {
  short: r => ['Tax on a gain from shares and share funds, sold early', pct(r.short)],
  long: r => ['Tax on a gain from shares and share funds, held for long', pct(r.long)],
  longOther: r => ['Tax on a gain from gold and overseas funds, held for long', pct(r.longOther)],
  months: r => ['Held for long means', `more than ${r.months.equity} months for shares and share funds, ${r.months.other} for others`],
  debtFrom: r => ['Bond fund units always taxed like income', `if bought since ${longDay(r.debtFrom)}`],
  exempt: r => ['Long-term gains on shares and share funds that are free each year', inr(r.exempt)],
  cess: r => ['Cess, on top of the tax', pct(r.cess)],
  slabs: r => ['Income tax rates', r.slabs.map(s => `${s}%`).join(', ')],
  carryYears: r => ['A loss can be carried forward for', `${count(r.carryYears)} years`],
  advanceFrom: r => ['Tax is paid in parts during the year from', inr(r.advanceFrom)],
  advanceBy: r => ['The parts are due by', dueDays(r.advanceBy)],
  elssYears: r => ['Tax-saving funds lock money in for', `${count(r.elssYears)} years`],
  tdsFrom: r => ['A bank deducts tax from a year’s interest of', inr(r.tdsFrom)],
  tdsSenior: r => ['A bank deducts tax, from age 60, from a year’s interest of', inr(r.tdsSenior)],
  stt: r => ['Securities transaction tax on shares you keep', over(pct(r.stt))],
  sttSameDay: r => ['Securities transaction tax on shares sold the same day', over(pct(r.sttSameDay))],
  sttFund: r => ['Securities transaction tax on selling a share fund', over(pct(r.sttFund))],
  stamp: r => ['Stamp duty on buying shares', over(pct(r.stamp))],
  stampSameDay: r => ['Stamp duty on shares sold the same day', over(pct(r.stampSameDay))],
  stampFund: r => ['Stamp duty on buying a fund', over(pct(r.stampFund))],
  gst: r => ['GST on the exchange’s and SEBI’s charges', pct(r.gst)],
  exchange: r => ['The exchange’s charge', over(pct(r.exchange))],
  sebi: r => ['SEBI’s fee', over(pct(r.sebi))],
  dp: r => ['Taking shares out of a demat account', `₹${r.dp.toFixed(2)}`],
};

export interface Change { from: string; lines: { what: string; now: string; before: string }[] }
/** The changes that begin after `after` and up to `until`, in words. */
export function changes(after: string, until = '9999-12-31'): Change[] {
  return TABLE.slice(1).filter(e => e.from > after && e.from <= until).map(e => {
    const i = TABLE.indexOf(e), now = rulesOn(e.from), before = rulesOn(TABLE[i - 1].from);
    return { from: e.from, lines: (Object.keys(SAY) as (keyof Rules)[]).flatMap(k => {
      const [what, a] = SAY[k]!(now), [, b] = SAY[k]!(before);
      return a === b ? [] : [{ what, now: a, before: b }];
    }) };
  });
}
/** One change in a sentence: "From 1 April 2099: cess, on top of the tax, 5% (4% until then)." */
export const changeText = (c: Change): string => `From ${longDay(c.from)}: ${c.lines.map(l => `${/^.[a-z ]/.test(l.what) ? l.what.charAt(0).toLowerCase() + l.what.slice(1) : l.what}: ${l.now} (${l.before} until then)`).join('; ')}.`;
