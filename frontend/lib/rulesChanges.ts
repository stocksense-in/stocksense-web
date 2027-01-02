// What a new entry in lib/rules.ts changes, in plain words. Pure, tested in lib/rules.test.ts and lib/rulesChange.test.ts.
import { rulesOn, TABLE, type Rules } from './rules.ts';
import { count, dueDays, inr, longDay, pct } from './rulesWords.ts';

const over = (p: string) => `${p} of the value`;
const SAY: { [K in keyof Rules]?: (r: Rules) => [what: string, value: string] } = {
  short: r => ['Tax on a gain from shares and share funds, sold early', pct(r.short)],
  long: r => ['Tax on a gain from shares and share funds, held for long', pct(r.long)],
  longOther: r => ['Tax on a gain from gold and overseas funds, held for long', pct(r.longOther)],
  months: r => ['Held for long means', `more than ${r.months.equity} months for shares and share funds, ${r.months.other} for others`],
  monthsListed: r => ['Held for long means, for gold, silver and foreign ETFs and older bond ETFs', `more than ${r.monthsListed} months`],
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
  sttEtf: r => ['Securities transaction tax on selling an ETF of shares', over(pct(r.sttEtf))],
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
