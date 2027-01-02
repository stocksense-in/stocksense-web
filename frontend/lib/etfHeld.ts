// What an ETF counts as for somebody who owns it: shares, bonds or gold, one industry or many, how its gain is taxed, and how far its price
// is from what it holds. Small on purpose: every page that adds up what someone owns loads it, and lib/etf.ts, with the words of the ETF
// pages, passes the shared parts on. Pure, tested in lib/etfHeld.test.ts. Sources of the tax rules: docs/course-sources.md, "ETFs you own".
import type { StockOut } from './api';
import type { Etf } from './etf';
import type { Split } from './checkup';
import type { EtfTag } from './paperBook';

/** An ETF with what is needed to value it. */
export type EtfQuote = Etf;

// ── price and value ─────────────────────────────────────────────────────────

/** % from which the gap is worth a note, and from which it is a warning. */
export const NOTE = 2, WARN = 5;
export type GapLevel = 'near' | 'note' | 'warn';
/** Rounded as it is shown, so that "2%" always counts as 2%. */
export const gapLevel = (pct: number): GapLevel => { const a = Math.abs(Number(pct.toFixed(1))); return a >= WARN ? 'warn' : a >= NOTE ? 'note' : 'near'; };
/** 72%, 2.9%, 0.08%: as many digits as matter. No sign. */
export const size = (v: number): string => { const a = Math.abs(v); return `${a.toLocaleString('en-IN', { maximumFractionDigits: a >= 20 ? 0 : a >= 1 ? 1 : 2 })}%`; };
/** "72% above", "0.1% below", "the same". */
export const gapWords = (pct: number): string => (Math.abs(pct) < 0.005 ? 'the same' : `${size(pct)} ${pct > 0 ? 'above' : 'below'}`);
/** What units worth this much at the market price hold, at the gap of the newest day with both. */
export const holds = (value: number, gapPct: number): number => value / (1 + gapPct / 100);

// ── selling ─────────────────────────────────────────────────────────────────

const LITTLE = 1e7, SCARCE = 1e6;
export type Ease = 'easy' | 'little' | 'hard';
export const easeOf = (traded: number, quiet: number): Ease => (traded < SCARCE || quiet >= 6 ? 'hard' : traded < LITTLE ? 'little' : 'easy');

// ── what it follows ─────────────────────────────────────────────────────────

const TRACKS: Record<string, string> = {
  'Nifty 50': 'NIFTY 50', 'Nifty Next 50': 'NIFTY Next 50', 'BSE Sensex': 'BSE Sensex', 'Nifty 100': 'NIFTY 100', 'Nifty 500': 'NIFTY 500', 'Nifty Midcap 150': 'NIFTY Midcap 150', 'Nifty Smallcap 250': 'NIFTY Smallcap 250', Gold: 'Gold', Silver: 'Silver',
};
/** The index as our funds name it (`tracks`), where we mark funds that copy it. */
export const tracksOf = (follows: string | null): string | null => (follows && TRACKS[follows]) || null;

/** One industry, in the names companies have on the site (SECTOR_LABELS in backend/stocksense/sectors.py), so that an ETF of banks adds to
 *  the banks someone owns. Themes over several industries, such as consumption or the public sector, are none of them. */
const INDUSTRY: [RegExp, string][] = [
  [/REIT/i, ''], [/ex-bank|financial services|capital markets|insurance/i, 'Financial Services'], [/bank/i, 'Banking'], [/\bauto\b|automotive/i, 'Automobile'], [/defence/i, 'Defence'],
  [/^(nifty|bse) (energy|oil & gas)$/i, 'Energy'], [/^(nifty|bse) fmcg$/i, 'FMCG'], [/health|hospital|pharma/i, 'Pharma & Healthcare'], [/metal|chemicals|cements/i, 'Metals & Materials'], [/realty/i, 'Real Estate'], [/^(nifty|bse) it$/i, 'IT Services'],
];
export const industryOf = (e: Pick<Etf, 'kind' | 'group' | 'follows'>): string | null =>
  (e.kind === 'shares' && e.group === 'theme' && e.follows && INDUSTRY.find(([name]) => name.test(e.follows!))?.[1]) || null;

/** How its value is counted among shares, bonds and gold, and a note when that needs saying. */
export function etfSplit(e: Pick<Etf, 'kind' | 'group' | 'follows'>): { split: Split; note: string | null } {
  const all = (part: keyof Split, note: string | null = null) => ({ split: { equity: 0, debt: 0, gold: 0, [part]: 1 }, note });
  switch (e.kind) {
    case 'gold': return all('gold');
    case 'silver': return all('gold', 'Silver is counted with gold, as a precious metal.');
    case 'bonds': return all('debt');
    case 'cash': return all('debt', 'It lends money for a day at a time: counted with bonds and cash.');
    case 'foreign': return all('equity', 'Shares of foreign companies: counted with shares.');
    case 'mixed': return { split: { equity: 0.5, debt: 0.5, gold: 0 }, note: 'It holds shares and bonds: counted as half and half.' };
    default: return all('equity', e.group !== 'theme' ? null : industryOf(e) ? `One industry: it also counts in how much you have in ${industryOf(e)}.` : 'One theme: if that part of the market does badly, it does too.');
  }
}

// ── tax ─────────────────────────────────────────────────────────────────────

/** How its gain is taxed (lib/tax.ts). Null where we can't tell from what it follows: one that mixes shares and bonds, or that may hold property trusts. */
export const etfTaxKind = (e: Pick<Etf, 'kind' | 'follows'>): Exclude<EtfTag, 'unsure'> | null =>
  (e.kind === 'mixed' || /REIT|InvIT/i.test(e.follows ?? '') ? null : e.kind === 'shares' ? 'equity' : e.kind === 'bonds' || e.kind === 'cash' ? 'listedDebt' : 'listed');

/** The same, as a practice order keeps it. */
export const etfTag = (e: Pick<Etf, 'kind' | 'follows'>): EtfTag => etfTaxKind(e) ?? 'unsure';

// ── practice ────────────────────────────────────────────────────────────────

/** An ETF where a company's price goes: nothing of a company but the symbol, the name and the price at the close. `symbol` is the one it is held by. */
export const etfAsQuote = (e: EtfQuote, symbol = e.symbol): StockOut & { etf: EtfQuote } => ({
  symbol, name: e.name, sector: null, sector_label: null, industry: null, market_cap: null, price: e.price, change_pct: null, week52_high: null, week52_low: null,
  pe: null, pb: null, roe: null, de: null, margin: null, dividend_yield: null, promoter: null, cagr: null, score: null, updated_at: null, stale: false,
  price_at: e.price_date ? `${e.price_date}T10:00:00Z` : null, etf: e, // 15:30 in India
});

/** One line beside an order when the price is far from the value; null when it isn't. `value`: what the units in the order cost. */
export function gapInOrder(gap: EtfQuote['gap'], value: number | null, buying: boolean): string | null {
  if (!gap || gapLevel(gap.pct) === 'near') return null;
  const part = value === null ? 0 : Math.abs(value - holds(value, gap.pct)), extra = part >= 1 ? `about ₹${Math.round(part).toLocaleString('en-IN')} of this order` : 'part of the price';
  return gap.pct > 0 ? `Its price was ${gapWords(gap.pct)} what it holds: ${extra} ${buying ? 'buys' : 'pays you for'} nothing but that gap, which can shrink at any time.`
    : `Its price was ${gapWords(gap.pct)} what it holds: ${buying ? 'you pay less than that, and may get less when you sell' : 'selling now gives up that difference'}.`;
}

// ── finding the quote ───────────────────────────────────────────────────────

/** The quote of each symbol asked for, which may be an earlier one; null when there is none. */
export const quotesFor = (symbols: string[], list: EtfQuote[]): Record<string, EtfQuote | null> =>
  Object.fromEntries(symbols.map(s => [s, list.find(e => e.symbol === s) ?? list.find(e => e.was?.includes(s)) ?? null]));
