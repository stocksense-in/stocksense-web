// ETFs (exchange-traded funds) in plain words: what one follows, how near its price is to what it holds, how easily it can be sold and
// what it did. Figures come from the API (backend/stocksense/etf.py). Pure, tested in lib/etf.test.ts.
import { fmtDate } from './dates.ts';
import { rupees } from './inr.ts';
import type { Fact } from './tipCheck';

export type EtfKind = 'shares' | 'gold' | 'silver' | 'bonds' | 'cash' | 'foreign' | 'mixed';
export type EtfGroup = 'broad' | 'smaller' | 'theme' | 'rule';
/** GET /etfs. `gap` is the market price over the value of what a unit holds (NAV), in %, on a day with both. */
export interface Etf {
  symbol: string; name: string; amc: string; kind: EtfKind; group: EtfGroup | null; follows: string | null;
  /** An overnight fund that pays out what it earns: its NAV stands still. */ pays_out: boolean;
  price: number; price_date: string;
  gap: { pct: number; date: string; typical: number } | null;
  /** Rupees on the middle day of the last `sessions`. */ traded: number; /** Of those, days with under ₹1 lakh. */ quiet: number; sessions: number;
  return_1y: number | null; return_3y: number | null; fall: number | null;
}
export interface EtfList { as_of: string | null; nav_to: string | null; etfs: Etf[]; closed: { symbol: string; name: string | null; last_day: string }[] }
export interface EtfGap {
  pct: number; date: string; price: number; nav: number;
  year: { days: number; from: string; typical: number; middle: number; wide: number; low: number; low_date: string; high: number; high_date: string };
}
export interface Beside { own: number; count: number; low: number; middle: number; high: number; from: string; to: string }
interface Stretch { pct: number; from: string; to: string }
export interface EtfDetail {
  symbol: string; was: string[]; isin: string; code: number; name: string; amc: string; kind: EtfKind; group: EtfGroup | null; follows: string | null; pays_out: boolean;
  launched: string | null; listed: string | null; price: number; price_date: string; split: string | null; nav: number | null; nav_date: string | null;
  gap: EtfGap | null; traded: { typical: number; sessions: number; none: number; quiet: number; last_day: string };
  returns: { y1: number | null; y3: number | null; y5: number | null; since: { pct: number; from: string } } | null;
  price_1y: number | null; fall: { pct: number; peak: string; trough: string; recovered: string | null } | null;
  year: { weeks: number; lost: number; worst: Stretch; best: Stretch } | null;
  alike: { y1?: Beside | null; y3?: Beside | null } | null;
  source: string; as_of: string; navs: [string, number][]; gaps: [string, number][]; same: Etf[];
}

// ── kinds ───────────────────────────────────────────────────────────────────

export type Shelf = EtfGroup | Exclude<EtfKind, 'shares'>;
/** What a list can be narrowed to, in the order a beginner meets them. */
export const SHELVES: { id: Shelf; label: string; note: string }[] = [
  { id: 'broad', label: 'Whole market', note: 'They copy an index of large companies, or of nearly all of them.' },
  { id: 'smaller', label: 'Mid and small', note: 'They copy an index of middle-sized or small companies, which usually falls further in a bad year.' },
  { id: 'theme', label: 'One industry', note: 'Each holds one part of the market, such as banks or IT. If that part does badly, nothing else in it makes up for it.' },
  { id: 'rule', label: 'By a rule', note: 'Each index picks its shares by a fixed rule, such as the steadiest or the fastest risers. A rule can trail the market for years.' },
  { id: 'gold', label: 'Gold', note: 'They hold gold, so they all follow its price in rupees.' },
  { id: 'silver', label: 'Silver', note: 'They hold silver, so they all follow its price in rupees.' },
  { id: 'bonds', label: 'Bonds', note: 'They hold bonds, which are loans. When interest rates rise, bonds already held are worth less.' },
  { id: 'cash', label: 'Overnight', note: 'They lend money for a day at a time. People keep money there between trades; it isn’t meant to grow much.' },
  { id: 'foreign', label: 'Foreign shares', note: 'They copy an index of shares listed abroad. Their prices here can be far above what they hold, so look at the gap first.' },
];
export const shelfOf = (e: { kind: EtfKind; group: EtfGroup | null }): Shelf => (e.kind === 'shares' ? e.group ?? 'broad' : e.kind);
export const shelfLabel = (e: { kind: EtfKind; group: EtfGroup | null }): string => SHELVES.find(s => s.id === shelfOf(e))?.label ?? 'Shares and bonds';

const metal = (e: { kind: EtfKind }) => (e.kind === 'gold' || e.kind === 'silver' ? e.kind : null);
/** "the Nifty 50 index", "the price of gold". */
export const followed = (e: { kind: EtfKind; follows: string | null }): string => (metal(e) ? `the price of ${metal(e)}` : e.follows ? `the ${e.follows} index` : 'an index');

export function followWords(e: { kind: EtfKind; group: EtfGroup | null; follows: string | null }): string {
  const index = followed(e);
  switch (shelfOf(e)) {
    case 'gold': case 'silver': return `It holds ${e.kind}, so its units follow ${index} in rupees.`;
    case 'cash': return `It lends money for a day at a time and follows ${index}. People keep money in it between trades. It isn’t meant to grow much.`;
    case 'bonds': return `It holds the bonds in ${index}. Bonds are loans: when interest rates rise, the ones already held are worth less.`;
    case 'foreign': return `It copies ${index}, whose shares are listed outside India. The rupee’s value matters too.`;
    case 'mixed': return `It copies ${index}, which is part shares and part bonds.`;
    case 'theme': return `It copies ${index}, so it holds one part of the market and nothing else. If that part does badly, it does too.`;
    case 'rule': return `It copies ${index}, which picks its shares by a fixed rule. Nobody judges them, and the rule can trail the market for years.`;
    case 'smaller': return `It copies ${index}: middle-sized or small companies, which usually fall further in a bad year. Nobody picks them.`;
    default: return `It copies ${index}: it holds what the index holds, and nobody picks.`;
  }
}

// ── price and value ─────────────────────────────────────────────────────────

/** % from which the gap is worth a note, and from which it is a warning. */
export const NOTE = 2, WARN = 5;
export type GapLevel = 'near' | 'note' | 'warn';
/** Rounded as it is shown, so that "2%" always counts as 2%. */
export const gapLevel = (pct: number): GapLevel => { const a = Math.abs(Number(pct.toFixed(1))); return a >= WARN ? 'warn' : a >= NOTE ? 'note' : 'near'; };

const num = (v: number, digits: number) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
/** 72%, 2.9%, 0.08%: as many digits as matter. No sign. */
export const size = (v: number): string => { const a = Math.abs(v); return `${num(a, a >= 20 ? 0 : a >= 1 ? 1 : 2)}%`; };
export const signed = (v: number, digits = 1): string => `${Number(v.toFixed(digits)) < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`;
/** "72% above", "0.1% below", "level". */
export const gapWords = (pct: number): string => (Math.abs(pct) < 0.005 ? 'the same' : `${size(pct)} ${pct > 0 ? 'above' : 'below'}`);
const money = (v: number) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What ₹1,000 bought at that price, in what the units hold. */
export const bought = (pct: number, paid = 1000): number => Math.round(paid / (1 + pct / 100));
/** % a buyer would lose if the price came back to the value and nothing else moved. */
export const atRisk = (pct: number): number => (pct / (100 + pct)) * 100;

export interface Said { title: string; text: string[] }
/** The gap of the newest day with both, and what it means for a buyer. */
export function gapSaid(e: Pick<EtfDetail, 'gap' | 'kind'>): Said | null {
  const g = e.gap;
  if (!g) return null;
  const level = gapLevel(g.pct), on = fmtDate(g.date);
  const first = `On ${on} it closed at ${money(g.price)}, and what one unit holds was worth ${money(g.nav)}.`;
  if (level === 'near') return { title: 'Its price is close to what it holds', text: [`${first} ${Math.abs(g.pct) < 0.005 ? 'The two were the same.' : `The price was ${gapWords(g.pct)}.`}`] };
  if (g.pct > 0) {
    return {
      title: `Buyers paid ${size(g.pct)} more than it holds`,
      text: [
        `${first} At that price, ₹1,000 bought ₹${num(bought(g.pct), 0)} of ${metal(e) ?? (e.kind === 'bonds' ? 'bonds' : e.kind === 'cash' ? 'what it holds' : 'shares')}.`,
        `The extra can shrink or go at any time. If the price had come back to the value with nothing else moving, somebody who bought that day would have lost ${size(atRisk(g.pct))}.`,
        ...(e.kind === 'foreign' ? [FOREIGN_WHY] : []),
      ],
    };
  }
  return { title: `It sold for ${size(g.pct)} less than it holds`, text: [`${first} A seller got that much less than the units were worth. A buyer paid less, and may get less too when selling.`] };
}
/** Sources: docs/course-sources.md, "ETFs". */
export const FOREIGN_WHY = 'Indian funds may put only so much money abroad. When a fund house has reached its limit it can’t make new units, and buyers bid up the ones already there.';
export const FOREIGN_HOURS = 'Markets abroad keep other hours than NSE, so their last prices are from another time of day. That alone can make a small gap, in either direction.';

/** How far the price strayed over the year. */
export function strayed(g: EtfGap): string {
  const y = g.year;
  if (y.days < 10) return `We can compare only ${y.days} ${y.days === 1 ? 'day' : 'days'} so far, too few to say what is usual.`;
  if (y.low > -0.005 && y.high < 0.005) return `On each of the ${y.days} days we can compare since ${fmtDate(y.from)}, the two were the same.`;
  const ends = y.low < 0 && y.high > 0 ? `It went from ${size(y.low)} below (${fmtDate(y.low_date)}) to ${size(y.high)} above (${fmtDate(y.high_date)}).`
    : y.high <= 0 ? `It was never above: at most ${size(y.low)} below, on ${fmtDate(y.low_date)}.` : `It was never below: at most ${size(y.high)} above, on ${fmtDate(y.high_date)}.`;
  const wide = y.wide ? ` On ${y.wide} of those days it was ${NOTE}% or more.` : ` It never reached ${NOTE}%.`;
  return `On the ${y.days} days we can compare since ${fmtDate(y.from)}, the gap was usually about ${size(y.typical)}. ${ends}${wide}`;
}

// ── selling ─────────────────────────────────────────────────────────────────

const LITTLE = 1e7, SCARCE = 1e6;
export type Ease = 'easy' | 'little' | 'hard';
export const easeOf = (traded: number, quiet: number): Ease => (traded < SCARCE || quiet >= 6 ? 'hard' : traded < LITTLE ? 'little' : 'easy');
export const EASE: Record<Ease, string> = { easy: 'Traded a lot', little: 'Little traded', hard: 'Hardly traded' };

export function sellSaid(t: EtfDetail['traded']): Said {
  const ease = easeOf(t.typical, t.quiet), tenth = t.typical / 10;
  const text = [t.typical > 0 ? `On a typical day ${rupees(t.typical)} of it changed hands. A tenth of that is ${rupees(tenth)}: selling more than that in one day can push the price down, by our rule of thumb.` : 'On a typical day nobody traded it at all.'];
  if (t.quiet) text.push(`On ${t.quiet} of the last ${t.sessions} trading days less than ₹1 lakh was traded${t.none ? `, and on ${t.none === t.quiet ? 'all of those' : `${t.none} of them`} there wasn’t one trade` : ''}.`);
  if (ease !== 'easy') text.push('When few people trade, the price you are shown can be old, and buyers may offer much less than it. A limit order names the lowest price you accept.');
  return { title: { easy: 'It is easy to sell', little: 'It sells, but not in large amounts', hard: 'It can be hard to sell' }[ease], text };
}

// ── the past ────────────────────────────────────────────────────────────────

const went = (v: number, yearly = false) => (Number(v.toFixed(1)) === 0 ? 'ended where it began' : `${v < 0 ? 'lost' : 'gained'} ${num(Math.abs(v), 1)}%${yearly ? ' a year' : ''}`);

export function pastSaid(e: Pick<EtfDetail, 'returns' | 'fall' | 'year' | 'nav_date' | 'pays_out'>): string[] {
  if (e.pays_out) return ['It pays out what it earns, so the value of a unit stays the same. AMFI’s values don’t show what was paid, and we have no record of it, so there is no return here.'];
  const out: string[] = [], r = e.returns, f = e.fall, y = e.year;
  if (!r) return ['We have no recent value for its units, so we can’t say what it did.'];
  if (f && f.pct <= -1) out.push(`At worst it fell ${size(f.pct)}, from ${fmtDate(f.peak)} to ${fmtDate(f.trough)}. ${f.recovered ? `It was back where it started by ${fmtDate(f.recovered)}.` : 'It hasn’t been back at that high since.'}`);
  if (y && y.weeks >= 52) out.push(`Of every 52-week stretch we have, ${y.lost === 0 ? 'none ended lower than it began' : `${Math.round((y.lost / y.weeks) * 100) || 'under 1'} in 100 ended lower than they began`}. The worst ${went(y.worst.pct)} (to ${fmtDate(y.worst.to)}), and the best one ${went(y.best.pct)} (to ${fmtDate(y.best.to)}).`);
  if (r.since.from > '2020-02-29' && e.returns) out.push(`Its record here starts on ${fmtDate(r.since.from)}, after the crash of early 2020, so it hasn’t been through one like that.`);
  return out;
}

/** When the price moved by another amount than what the ETF holds. */
export function apart(e: Pick<EtfDetail, 'returns' | 'price_1y' | 'nav_date'>): string | null {
  const own = e.returns?.y1, paid = e.price_1y;
  if (own == null || paid == null || Math.abs(own - paid) < 3) return null;
  return `In the year to ${fmtDate(e.nav_date)}, what it holds ${went(own)}, and its market price ${went(paid)}. The difference is the gap between price and value ${paid > own ? 'widening' : 'narrowing'}, not anything it owns, and it can turn around.`;
}

export function alikeSaid(e: Pick<EtfDetail, 'alike' | 'follows' | 'kind'>): string | null {
  const a = e.alike?.y3 ?? e.alike?.y1;
  if (!a) return null;
  const three = a === e.alike?.y3, near = a.high - a.low < (three ? 0.3 : 0.6);
  return `${a.count} ETFs that follow ${followed(e)} have values for the same ${three ? 'three years' : 'year'}, to ${fmtDate(a.to)}. They went from ${signed(a.low, 2)} to ${signed(a.high, 2)}${three ? ' a year' : ''}. This one did ${signed(a.own, 2)}, and the middle one ${signed(a.middle, 2)}. `
    + (near ? 'They hardly differ, so how near the price stays to the value, and how much is traded, matter more.' : 'They hold the same things, so the difference comes from what each costs and how closely it copies.');
}

/** Why there is no such comparison. */
export function notAlike(e: Pick<EtfDetail, 'returns' | 'pays_out'>): string {
  if (e.pays_out) return 'This one pays out what it earns, so its value can’t show how closely it follows.';
  return e.returns?.y1 == null ? 'We don’t have a year of values for this one, so we can’t say how closely it follows.' : 'Too few of them have a year of values for the same days to say which follows more closely.';
}

// ── an index fund instead ───────────────────────────────────────────────────

const TRACKS: Record<string, string> = {
  'Nifty 50': 'NIFTY 50', 'Nifty Next 50': 'NIFTY Next 50', 'BSE Sensex': 'BSE Sensex', 'Nifty 100': 'NIFTY 100', 'Nifty 500': 'NIFTY 500', 'Nifty Midcap 150': 'NIFTY Midcap 150', 'Nifty Smallcap 250': 'NIFTY Smallcap 250', Gold: 'Gold', Silver: 'Silver',
};
/** The query of the funds page's list that follows the same thing, and its name. We mark funds for a few indices only, so null doesn't mean there is none. */
export function fundsAlike(follows: string | null): { query: string; label: string } | null {
  const tracks = follows ? TRACKS[follows] : undefined;
  if (!tracks) return null;
  const of = tracks === 'Gold' || tracks === 'Silver';
  return { query: new URLSearchParams({ category: of ? 'FoF Domestic' : 'Index Fund (Equity)', tracks }).toString(), label: of ? `${tracks} funds` : `${tracks} index funds` };
}

/** A search of the funds page where a fund for the same index may be found by its name. */
export const fundSearch = (e: { kind: EtfKind; follows: string | null }): string | null => (e.follows && (e.kind === 'shares' || e.kind === 'foreign') ? e.follows : null);

// ── finding one in the list ─────────────────────────────────────────────────

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Those whose symbol, name, index or fund house holds every word. "nifty bees" finds NIFTYBEES. */
export function matching(list: Etf[], q: string): Etf[] {
  const words = q.toLowerCase().split(/[^a-z0-9&+]+/).filter(w => w && !/^(etfs?|funds?)$/.test(w)), joined = flat(q);
  if (!words.length) return joined ? list : [...list];
  return list.filter(e => { const text = `${e.symbol} ${e.name} ${e.follows ?? ''} ${e.amc} ${e.kind}`.toLowerCase(); return words.every(w => text.includes(w)) || (joined.length >= 4 && flat(text).includes(joined)); });
}
/** Those far from their value, the furthest first. */
export const farFrom = (list: Etf[]): Etf[] => list.filter(e => e.gap && gapLevel(e.gap.pct) === 'warn').sort((a, b) => Math.abs(b.gap!.pct) - Math.abs(a.gap!.pct));

// ── what the tip check says about one ───────────────────────────────────────

export function etfFacts(e: EtfDetail): Fact[] {
  const gap = gapSaid(e), sell = sellSaid(e.traded), easy = easeOf(e.traded.typical, e.traded.quiet) === 'easy', past = pastSaid(e), r = e.returns;
  return [
    { id: 'selling', topic: 'trading', title: 'How easily could you sell it?', tone: easy ? 'plain' : 'look', text: sell.text.join(' '), short: e.traded.typical > 0 ? `On a typical day ${rupees(e.traded.typical)} of it is traded` : 'On a typical day nobody trades it' },
    gap && e.gap ? { id: 'gap', topic: 'price', title: 'Is its price near what it holds?', tone: gapLevel(e.gap.pct) === 'near' ? 'plain' : 'look', text: gap.text.join(' '), short: gapLevel(e.gap.pct) === 'near' ? `Its price is near what it holds (${gapWords(e.gap.pct)})` : `Its price was ${gapWords(e.gap.pct)} what it holds on ${fmtDate(e.gap.date)}` }
      : { id: 'gap', topic: 'price', title: 'Is its price near what it holds?', tone: 'unknown', text: 'We have no value of its units for a day it was traded on lately, so we can’t say. The exchange shows one while the market is open.', short: 'Whether its price is near what it holds' },
    ...(past.length ? [{ id: 'fall', topic: 'price', title: 'What has it already done?', tone: 'plain', text: `${r?.y1 != null ? `In the last year what it holds ${went(r.y1)}. ` : ''}${past[0]}`, short: r?.y1 != null ? `In the last year what it holds ${went(r.y1)}` : 'It has no full year behind it here' } satisfies Fact] : []),
    { id: 'cost', topic: 'price', title: 'What does it cost a year?', tone: 'unknown', text: 'Every ETF takes a yearly cost out of its value. We don’t have that figure. The fund house gives it on its website, as the expense ratio.', short: 'What it costs a year' },
  ];
}

// ── what the server draws: nothing that comes from a price ──────────────────

export type EtfName = Pick<EtfDetail, 'symbol' | 'name' | 'amc' | 'kind' | 'group' | 'follows' | 'launched' | 'was'>;
export const etfTitle = (e: EtfName): string => `${e.name} (${e.symbol}): price against value`;
export const etfDescription = (e: EtfName): string => `${followWords(e)} How far its price on NSE is from the value of what it holds, how much of it is traded in a day, and what it did in good and bad years.`;

export function etfParts(e: EtfName): { id: string; title: string; text: string[] }[] {
  const alike = fundsAlike(e.follows), opened = e.launched && e.launched > '1964' ? ` and opened in ${fmtDate(e.launched).replace(/^\d+ /, '')}` : '';
  return [
    { id: 'what', title: 'What is it?', text: [`${e.name} is run by ${e.amc}${opened}. ${followWords(e)}`, `It trades on NSE as ${e.symbol}${e.was.length ? `, and did as ${e.was.join(' and ')} before` : ''}. You buy it from another investor through a broker, so you need a demat account.`] },
    { id: 'two', title: 'Why does it have two prices?', text: ['One is what its units hold, which the fund house works out each evening and calls NAV. The other is what people paid for it on the exchange that day. They are usually close, because large traders gain by closing a gap. When new units can’t be made or few people trade, the gap can stay open, and a buyer can pay well over the value.'] },
    { id: 'fund', title: 'When is an index fund simpler?', text: [`An index fund is bought from the fund house at the day’s NAV. There is no gap to pay, no buyer to find, no demat account, and a monthly SIP is easy. ${alike ? `There are ${alike.label.replace(/^(Gold|Silver)/, m => m.toLowerCase())} that follow the same thing. ` : ''}An ETF suits somebody who already has a demat account and wants to choose the moment and the price.`] },
  ];
}

/** For the answer to a group (lib/tipReply.ts): how far the price was from what it holds, when that is worth saying. Made from our figures alone. */
export const etfReply = ({ gap }: Pick<EtfDetail, 'gap'>): { gap: string | null } =>
  ({ gap: gap && gapLevel(gap.pct) !== 'near' ? `On ${fmtDate(gap.date)} its price was ${gapWords(gap.pct)} what it holds.` : null });
