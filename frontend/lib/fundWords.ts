// A mutual fund in plain words, written by fixed rules from AMFI's figures: for the page a search or a shared link opens, its
// title, its description and its picture. Pure, tested in lib/fundWords.test.ts.
import { CRASH, type FundDetail, oneOffNote, similarName } from './mf.ts';

export type FundFacts = Pick<FundDetail, 'code' | 'name' | 'amc' | 'category' | 'tracks' | 'nav_date' | 'launched' | 'history_from' | 'return_3y' | 'return_5y' | 'rolling_3y_beat_pct' | 'rolling_3y_periods'
  | 'max_drawdown' | 'similar_drawdown' | 'drawdown_peak' | 'drawdown_trough' | 'category_median' | 'category_funds' | 'regular'
  | 'kin' | 'moved' | 'one_off'>;
export interface FundPart { id: 'kind' | 'record' | 'fall' | 'cost'; title: string; text: string[] }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const month = (iso: string) => day(iso).replace(/^\d+ /, '');
const pct = (v: number, digits = 1) => `${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: digits })}%`;
// AMFI gives a few funds a placeholder for the day they opened, such as 1 January 1900. India's first fund is from 1964.
const opened = (f: FundFacts) => (f.launched && f.launched > '1964' ? month(f.launched) : null);
const metal = (f: FundFacts) => (f.tracks === 'Gold' || f.tracks === 'Silver' ? f.tracks.toLowerCase() : null);
const copies = (f: FundFacts) => !!f.tracks || /^Index Fund\b/.test(f.category);

const gave = (v: number) => (v < 0 ? `lost ${pct(v)} a year` : `returned ${pct(v)} a year`);

function record(f: FundFacts): string[] {
  const years = f.return_5y !== null ? 5 : f.return_3y !== null ? 3 : null;
  if (!years) return [];
  const own = (years === 5 ? f.return_5y : f.return_3y)!, middle = copies(f) ? null : years === 5 ? f.category_median?.return_5y : f.category_median?.return_3y;
  const out = [`Over the ${years === 5 ? 'five' : 'three'} years to ${day(f.nav_date)} it ${gave(own)}${middle != null ? `. The middle ${f.kin ? `one of ${similarName({ by: 'kind', name: f.kin })}` : `${f.category} fund`} ${gave(middle)}` : ''}.`];
  const once = oneOffNote(f);
  if (once) out.push(once);
  if (!copies(f) && f.rolling_3y_beat_pct !== null && (f.rolling_3y_periods ?? 0) >= 52) {
    out.push(`One end date can flatter a fund, so we also look at every three-year stretch in its history: it did better than the middle fund of its kind in ${pct(f.rolling_3y_beat_pct, 0)} of them.`);
  }
  out.push(copies(f) ? 'A fund like this should do what it copies does, less its cost. Compare it with others that copy the same thing, mainly on cost.' : 'These are past figures. A fund that did well for years can do badly in the next ones, and often does.');
  return out;
}

function fall(f: FundFacts): string[] {
  if (f.max_drawdown == null || f.max_drawdown > -0.05) return [];
  const when = f.drawdown_peak && f.drawdown_trough ? `, between ${month(f.drawdown_peak)} and ${month(f.drawdown_trough)}` : '';
  const alike = f.similar_drawdown != null && !copies(f) ? ` The middle fund of its kind fell ${pct(f.similar_drawdown, 0)} over the same years.` : '';
  const young = f.history_from > '2020-02-29' ? f.launched && f.launched < '2020-01-01' ? ` We hold its values only from ${month(f.history_from)}, so what it did in the crash of early 2020 isn’t here.`
    : f.max_drawdown <= CRASH ? '' : ' It opened after the crash of early 2020, so it hasn’t been through one like that.' : '';
  const digits = f.max_drawdown > -5 ? 1 : 0, left = Math.round(10_000 * (1 + f.max_drawdown / 100) / 10) * 10;
  return [
    `At worst it lost ${pct(f.max_drawdown, digits)} from a high point to the next low${when}, by each week’s last value.${alike}${young}`,
    `₹10,000 put in at that high point would have been worth about ₹${left.toLocaleString('en-IN')} at the low. Think about whether you could have left it alone.`,
  ];
}

/** `note` is what a fund of its kind holds, `lock` how long money is locked in: categoryNote and lockIn in lib/mf.ts. */
export function fundParts(f: FundFacts, note: string | null, lock: string | null): FundPart[] {
  const what = metal(f) ? `It follows the price of ${metal(f)}.` : f.tracks ? `It copies the ${f.tracks}: it holds what the index holds, and nobody picks.` : note ?? '';
  const gap = f.regular?.gap_5y ?? f.regular?.gap_3y ?? null;
  const all: FundPart[] = [
    { id: 'kind', title: 'What kind of fund is it?', text: [`${f.name} is run by ${f.amc}${opened(f) ? ` and opened in ${opened(f)}` : ''}. AMFI lists it under ${f.category}. ${what}`.trim(), f.moved ? `Until ${month(f.moved.on)} it was ${f.moved.was}, run by ${f.moved.amc}. The figures here run through that change.` : '', lock ?? ''].filter(Boolean) },
    { id: 'record', title: 'How has it done?', text: record(f) },
    { id: 'fall', title: 'How far has it fallen?', text: fall(f) },
    { id: 'cost', title: 'Direct or regular plan?', text: ['The figures here are for the direct plan, which you buy from the fund company or an app that takes no commission.'
      + (gap !== null && gap > 0 ? ` The regular plan holds the same things and pays whoever sold it: it gave ${pct(gap, 2)} a year less over ${f.regular?.gap_5y != null ? 'five' : 'three'} years.` : ' If a fund also has a regular plan, that one holds the same things and pays whoever sold it, so it gives a little less.')] },
  ];
  return all.filter(p => p.text.length);
}

/** Whether its page has something to say to somebody who searched. The API's /addresses gives the sitemap the same answer. */
export const enoughFund = (f: FundFacts): boolean => f.return_3y !== null;

/** Without what it used to be called, for a title, a description and a picture. */
export const nameNow = (f: Pick<FundFacts, 'name'>): string => f.name.replace(/\s*\((?:erstwhile|formerly|earlier)[^)]*\)?/gi, '').trim() || f.name;

export const fundTitle = (f: FundFacts): string => `${nameNow(f)}: ${copies(f) ? 'what it copies, its record and its risk' : 'its record, its risk and what to check'}`;

export function fundDescription(f: FundFacts, note: string | null): string {
  const what = metal(f) ? `It follows the price of ${metal(f)}.` : f.tracks ? `It copies the ${f.tracks}.` : note ?? `AMFI lists it under ${f.category}.`;
  const low = f.max_drawdown !== null && f.max_drawdown <= -1 ? ` At worst it fell ${pct(f.max_drawdown, 0)}.` : '';
  return `${what}${low} How ${nameNow(f)} did beside similar funds, how bumpy it was, and what to check before you put money in.`;
}

/** For the picture of a shared link. No returns: a picture of a return is an advertisement. */
export function fundFacts(f: FundFacts): { label: string; value: string }[] {
  const out = [{ label: f.tracks ? 'It copies' : 'Kind of fund', value: f.tracks ?? f.category }];
  if (opened(f)) out.push({ label: 'Open since', value: opened(f)! });
  if (f.max_drawdown !== null && f.max_drawdown <= -1) out.push({ label: 'Its worst fall so far', value: pct(f.max_drawdown, 0) });
  return out;
}
