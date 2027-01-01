// What the lessons and their questions say with {name}, filled in from lib/rules.ts. Pure, tested in lib/rules.test.ts.
import { rulesOn, TABLE, TEXT_DAY } from './rules.ts';
import { inr, longDay, pct } from './rulesWords.ts';

/** "1.25" for ₹1,25,000. */
const lakh = (v: number): string => String(+(v / 100_000).toFixed(4));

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
