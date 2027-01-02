// Two or three companies side by side (/compare?s=INFY,TCS): the address, which figures can fairly be
// weighed against each other, and what the real difference is in words. There is no total and no winner:
// a company is only ever ahead on one figure, and only where the figure means the same for all of them.
// Pure functions with only type imports, tested in lib/compare.test.ts.
import type { Financials, History, Holders, ScoreDetail, StockOut } from './api';
import { MAX_COMPARE } from './links.ts';

export { compareHref, MAX_COMPARE } from './links.ts';

const SYMBOL_RE = /^[A-Za-z0-9&_-]{1,20}$/; // as in lib/company.ts

export interface Asked { symbols: string[]; /** Not a symbol at all. */ bad: string[]; /** Past the third. */ extra: string[] }

/** Reads ?s=INFY,TCS. Repeats are dropped, and what can't be used is returned so the page can say so. */
export function parseCompare(params: URLSearchParams | null): Asked {
  const words = [...new Set((params?.get('s') ?? '').split(',').map(w => w.trim().toUpperCase()).filter(Boolean))];
  const good = words.filter(w => SYMBOL_RE.test(w));
  return { symbols: good.slice(0, MAX_COMPARE), bad: words.filter(w => !SYMBOL_RE.test(w)).map(w => w.slice(0, 20)).slice(0, 3), extra: good.slice(MAX_COMPARE, MAX_COMPARE + 5) };
}

/** "Infosys Limited" → "Infosys". A name too long for a sentence gives way to the symbol. */
export function shortName(name: string | null, symbol: string): string {
  const s = (name ?? '').replace(/[\s,]+(limited|ltd\.?)$/i, '').trim();
  return s && s.length <= 28 ? s : symbol;
}

export type FigureId = 'margin' | 'roe' | 'growth' | 'de' | 'pe' | 'pledged';
/** Sales growth a year. `from` and `to` are fiscal years, or null when only the ready-made 3-year figure is known. */
export interface Growth { pct: number; from: number | null; to: number | null }

/** One company, cut down to what is compared. */
export interface Side {
  symbol: string; name: string;
  sector: string | null; sectorLabel: string | null; lender: boolean;
  marketCap: number | null;
  profit: { year: number; value: number } | null;
  growth: Growth | null;
  margin: number | null; roe: number | null; de: number | null; pe: number | null; pledged: number | null;
  /** The pledged figure counts shares tied up in other ways too. */ tied?: boolean;
  /** Losses have used up the owners' money: no debt to equity and no ROE, and that is worse than any. */ usedUp?: boolean;
  /** Figures that say more about the accounts than the business: shown, never held up as ahead. */
  odd: FigureId[];
}

type SideStock = Pick<StockOut, 'symbol' | 'name' | 'sector' | 'sector_label' | 'market_cap' | 'margin' | 'roe' | 'de' | 'pe' | 'cagr' | 'promoter' | 'one_off_gain'> & Partial<Pick<StockOut, 'used_up'>>;

/** Yearly sales growth over three years: the figure the score uses, on every page, with the years it covers where the filed results show them. */
export function growthOf(fin: Pick<Financials, 'years'> | null, cagr: number | null): Growth | null {
  if (cagr == null) return null;
  const years = (fin?.years ?? []).filter(y => y.revenue != null).sort((a, b) => a.fiscal_year - b.fiscal_year);
  const last = years[years.length - 1];
  const first = last && years.find(y => y.fiscal_year === last.fiscal_year - 3);
  if (first && (first.revenue as number) > 0 && (last.revenue as number) > 0) {
    const filed = (((last.revenue as number) / (first.revenue as number)) ** (1 / 3) - 1) * 100;
    if (Math.abs(filed - cagr) < 0.6) return { pct: cagr, from: first.fiscal_year, to: last.fiscal_year };
  }
  return { pct: cagr, from: null, to: null };
}

export function sideOf(i: { stock: SideStock; score: Pick<ScoreDetail, 'breakdown'>; fin: Pick<Financials, 'years'> | null; holders: Pick<Holders, 'quarters' | 'pledge'> | null; lender: boolean; /** ODD in lib/profile.ts */ oddFrom: { roe: number; cagr: number; margin: number } }): Side {
  const { stock: s, fin, holders, lender, oddFrom } = i;
  const last = (fin?.years ?? []).filter(y => y.net_profit != null).sort((a, b) => b.fiscal_year - a.fiscal_year)[0];
  const quarter = [...(holders?.quarters ?? [])].sort((a, b) => b.quarter_end.localeCompare(a.quarter_end))[0];
  const growth = growthOf(fin, s.cagr);
  // Without a promoter group there is nothing to pledge, which isn't the same as pledging nothing.
  const promoters = quarter?.promoter_pct ?? s.promoter;
  const given = holders?.pledge?.pledged_pct_of_promoter ?? quarter?.promoter_pledged_pct ?? null;
  // As on its own page: "none" only when nothing is tied up in another way either (promoterCheck in lib/checklist.ts)
  const tied = (quarter?.promoter_encumbered_pct ?? 0) - (given ?? 0) >= 1;
  const pledged = tied ? quarter!.promoter_encumbered_pct! : given;
  const price = i.score.breakdown.find(p => p.metric === 'pe');
  const median = price?.peers?.median ?? null;
  const pe = s.pe != null && s.pe > 0 ? s.pe : null;
  const odd: FigureId[] = [];
  const lifted = (id: 'roe' | 'margin' | 'pe') => !!s.one_off_gain && id in s.one_off_gain.figures; // by a one-off gain: its text says which
  if (s.roe != null && (s.roe >= oddFrom.roe || lifted('roe'))) odd.push('roe');
  if (growth && growth.pct >= oddFrom.cagr) odd.push('growth');
  if (!lender && s.margin != null && (s.margin >= oddFrom.margin || lifted('margin'))) odd.push('margin');
  // Far under its sector's: a one-off gain, or trouble ahead (priceCheck in lib/checklist.ts).
  if (pe != null && (lifted('pe') || price?.verdict === 'unclear' || (median != null && median > 0 && pe < 0.4 * median))) odd.push('pe');
  return {
    symbol: s.symbol, name: shortName(s.name, s.symbol), sector: s.sector, sectorLabel: s.sector_label, lender, marketCap: s.market_cap,
    profit: last ? { year: last.fiscal_year, value: last.net_profit as number } : null,
    growth, margin: s.margin, roe: s.roe, de: lender ? null : s.de, pe, odd,
    pledged: promoters != null && promoters < 1 ? null : pledged, ...(tied && { tied }), ...(s.used_up && { usedUp: true }),
  };
}

const value = (s: Side, id: FigureId): number | null => (id === 'growth' ? s.growth?.pct ?? null : s[id]);
const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const sameSector = (sides: Side[]) => !!sides[0].sector && sides[0].sector !== 'general' && sides.every(s => s.sector === sides[0].sector);
/** Lenders with lenders, or none of them a lender. */
const sameKind = (sides: Side[]) => sides.every(s => s.lender === sides[0].lender);

/** How far apart two figures must be before one is ahead: points, or for P/E a share of the lower one. */
const GAP: Record<FigureId, number> = { margin: 1.5, roe: 3, growth: 2, de: 0.15, pe: 0.1, pledged: 5 };
const LOW_IS_AHEAD: FigureId[] = ['de', 'pe', 'pledged'];

function word(id: FigureId, v: number): string {
  if (id === 'margin') return v > 0 ? 'Keeps more' : 'Loses less';
  if (id === 'roe') return v > 0 ? 'Earns more' : 'Loses less';
  if (id === 'growth') return v > 0 ? 'Growing faster' : 'Shrinking less';
  return { de: 'Owes less', pe: 'Costs less', pledged: 'Fewer pledged' }[id];
}

export interface Verdict {
  /** Which company is ahead on this figure, by its place in the list. */
  ahead: number | null;
  /** How it is ahead: "Owes less". */
  word: string;
  /** Why nobody is ahead, when nobody is. */
  note: string | null;
}

/** Whether one company is ahead on a figure, or why that can't be said. A missing figure never counts against anyone. */
export function judge(id: FigureId, sides: Side[]): Verdict {
  const none = (note: string | null): Verdict => ({ ahead: null, word: '', note });
  if (sides.length < 2) return none(null);
  if (id === 'de' && sides.some(s => s.lender)) {
    return none(sides.every(s => s.lender) ? 'Not compared: borrowing is a lender’s business.' : 'Not compared: a lender borrows in order to lend.');
  }
  if (id !== 'pledged' && !sameKind(sides)) return none('Not compared: a financial company’s figures work differently.');
  if ((id === 'margin' || id === 'de' || id === 'pe') && !sameSector(sides)) return none('Not compared: what is normal depends on the kind of business.');
  const spent = (id === 'de' || id === 'roe') ? sides.filter(s => s.usedUp) : [];
  if (spent.length) return none(`At ${and(spent.map(s => s.name))}, losses have used up the owners’ money. So there is no figure, and that is worse than a weak one.`);
  const known = sides.map((s, i) => ({ s, i, v: value(s, id) })).filter((x): x is { s: Side; i: number; v: number } => x.v !== null);
  if (known.length < 2) return none(known.length ? 'Nothing to compare it with.' : null);
  const odd = known.filter(k => k.s.odd.includes(id));
  if (odd.length) return none(`Not compared: ${and(odd.map(k => k.s.name))} ${odd.length > 1 ? 'have unusual figures' : 'has an unusual figure'}. Find out why first.`);
  if (id === 'growth' && known.some(k => k.s.growth!.from !== known[0].s.growth!.from || k.s.growth!.to !== known[0].s.growth!.to)) {
    return none('Not compared: they cover different years.');
  }
  const low = LOW_IS_AHEAD.includes(id);
  const [first, ...rest] = [...known].sort((a, b) => (low ? a.v - b.v : b.v - a.v));
  const gap = id === 'pe' ? GAP.pe * first.v : GAP[id];
  const close = rest.filter(k => Math.abs(k.v - first.v) < gap);
  if (!close.length) return { ahead: first.i, word: word(id, first.v), note: null };
  if (close.length < rest.length) return none(`${and([first, ...close].map(k => k.s.name))} are about the same.`);
  return none(rest.every(k => k.v === first.v) ? null : 'About the same.');
}

const FIGURES: FigureId[] = ['margin', 'roe', 'growth', 'de', 'pe', 'pledged'];
const one = (v: number) => Number(v.toFixed(1)).toLocaleString('en-IN'); // rounded as fmtPct does, so a sentence and its table agree
const crore = (v: number) => (v >= 100_000 ? `₹${(v / 100_000).toFixed(2)} lakh crore` : v < 10 ? `₹${one(v)} crore` : `₹${Math.round(v).toLocaleString('en-IN')} crore`);
const times = (r: number) => { const step = r < 20 ? 1 : 10 ** (Math.floor(Math.log10(r)) - 1); return (Math.round(r / step) * step).toLocaleString('en-IN'); };
const possessive = (name: string) => `${name}’s`;

/** What being ahead comes to, as a clause: "Infosys costs less for what it earns (14.6 times a year’s profit, against 17.8)". */
function clause(id: FigureId, who: string, whose: string, mine: number, next: number, nextName: string | null): string {
  const at = nextName ? ` for ${nextName}` : '';
  switch (id) {
    case 'margin': return mine > 0 ? `${who} keeps more of each sale as profit (${one(mine)}%, against ${one(next)}%${at})` : `${who} loses less on each sale (${one(-mine)}%, against ${one(-next)}%${at})`;
    case 'roe': return mine > 0 ? `${who} earns more on its owners’ money (${one(mine)}% a year, against ${one(next)}%${at})` : `${who} loses less of its owners’ money (${one(-mine)}% a year, against ${one(-next)}%${at})`;
    case 'growth': return mine > 0 ? `${whose} sales have grown faster (${one(mine)}% a year, against ${one(next)}%${at})` : `${whose} sales have shrunk less (${one(-mine)}% a year, against ${one(-next)}%${at})`;
    case 'de': return `${who} owes less (₹${mine.toFixed(2)} for each ₹1 its owners have in it, against ₹${next.toFixed(2)}${at})`;
    case 'pe': return `${who} costs less for what it earns (${one(mine)} times a year’s profit, against ${one(next)}${at})`;
    case 'pledged': return `${whose} promoters have less of their stake pledged or tied up (${one(mine)}%, against ${one(next)}%${at})`;
  }
}

/** A profit or loss many times what the whole company is worth: a collapse, or a slip in the filing's units. Either way, not for a headline. */
export const doubtful = (s: Side): boolean => s.profit !== null && s.marketCap !== null && Math.abs(s.profit.value) > 5 * s.marketCap;

/** What sets them apart, in at most two sentences built from the figures. Never who is better. */
export function difference(sides: Side[]): string[] {
  if (sides.length < 2) return [];
  const out: string[] = [];
  const lenders = sides.filter(s => s.lender), others = sides.filter(s => !s.lender);
  if (lenders.length && others.length) {
    out.push(`${and(lenders.map(s => s.name))} ${lenders.length > 1 ? 'are financial companies' : 'is a financial company'} and ${and(others.map(s => s.name))} ${others.length > 1 ? 'aren’t' : 'isn’t'}, so most of their figures can’t be weighed against each other.`);
  } else if (!sameSector(sides)) {
    const labels = sides.map(s => (s.sectorLabel && s.sector !== 'general' ? `${s.name} (${s.sectorLabel})` : s.name));
    out.push(`${and(labels)} are in different kinds of business, so what is normal for one may not be for ${sides.length > 2 ? 'the others' : 'the other'}.`);
  }

  // Results from about the same time only: a loss four years ago isn't news beside last year's profit.
  const newest = Math.max(...sides.map(s => s.profit?.year ?? 0));
  const recent = sides.filter(s => s.profit && s.profit.year >= newest - 1 && !doubtful(s));
  const lost = recent.filter(s => s.profit!.value < 0), made = recent.filter(s => s.profit!.value > 0);
  const fy = (y: number) => `FY${String(y).slice(-2)}`;
  if (lost.length && made.length) {
    const say = (s: Side, verb: string) => `${s.name} ${verb} ${crore(Math.abs(s.profit!.value))} in ${fy(s.profit!.year)}`;
    out.push(`${and(lost.map(s => say(s, 'lost')))}, while ${and(made.map(s => say(s, 'made a profit of')))}.`);
  }

  const spent = sides.filter(s => s.usedUp);
  if (spent.length) out.unshift(`At ${and(spent.map(s => s.name))}, losses have used up the money the owners put in.`);

  const sized = sides.filter(s => s.marketCap !== null && s.marketCap > 0).sort((a, b) => b.marketCap! - a.marketCap!);
  const big = sized[0], small = sized[sized.length - 1];
  if (sized.length > 1 && big.marketCap! / small.marketCap! >= 5) {
    const tail = small.marketCap! < 30_000 ? `; the price of a company as small as ${small.name} usually swings harder, and its shares can be slow to sell` : '';
    out.push(`${big.name} is about ${times(big.marketCap! / small.marketCap!)} times the size of ${small.name}${tail}.`);
  }

  // The widest fair gap, then what another company has going for it: a trade-off says more than a list.
  const gaps = FIGURES.flatMap(id => {
    const v = judge(id, sides);
    if (v.ahead === null) return [];
    const mine = value(sides[v.ahead], id)!;
    const next = sides.map((s, i) => ({ s, i, v: value(s, id) })).filter(x => x.i !== v.ahead && x.v !== null)
      .sort((a, b) => Math.abs(a.v! - mine) - Math.abs(b.v! - mine))[0];
    const unit = id === 'pe' ? GAP.pe * mine : GAP[id];
    return [{ id, at: v.ahead, mine, next: next.v!, nextName: sides.length > 2 ? next.s.name : null, size: Math.abs(next.v! - mine) / unit }];
  }).sort((a, b) => b.size - a.size);
  if (gaps.length) {
    const say = (g: (typeof gaps)[number], again = false) => clause(g.id, again ? 'it' : sides[g.at].name, again ? 'its' : possessive(sides[g.at].name), g.mine, g.next, g.nextName);
    const other = gaps.find(g => g.at !== gaps[0].at), more = gaps[1];
    out.push(`${say(gaps[0])}${other ? `, while ${say(other)}` : more ? `, and ${say(more, true)}` : ''}.`);
  } else if (!out.length) {
    const close = FIGURES.some(id => id !== 'pledged' && sides.filter(s => value(s, id) !== null).length > 1 && !/^Not compared/.test(judge(id, sides).note ?? ''));
    out.push(close ? 'On the figures that can be compared, there is little between them.' : 'Too few of their figures are reported to say what sets them apart.');
  }
  return out.slice(0, 2);
}

const DAY = 86_400, IST = 19_800;
export interface SameDates {
  /** Days every company has a price for, as the API's timestamps. */
  t: number[];
  /** Each company's price with its first shared day as 100; null when it has no history. */
  values: (number[] | null)[];
  /** The company whose prices start well after the others', which is why the chart starts late. */
  late: number | null;
}

/** Prices on the same days, all starting at 100. A company without prices is left out, not drawn flat. */
export function sameDates(histories: (Pick<History, 'points'> | null)[]): SameDates {
  const byDay = histories.map(h => {
    const pts = (h?.points ?? []).filter(p => p.close > 0);
    return pts.length > 1 ? new Map(pts.map(p => [Math.floor((p.t + IST) / DAY), p])) : null;
  });
  const have = byDay.filter(m => m !== null);
  if (!have.length) return { t: [], values: byDay.map(() => null), late: null };
  const days = [...have[0].keys()].filter(d => have.every(m => m.has(d))).sort((a, b) => a - b);
  const starts = byDay.map(m => (m ? Math.min(...m.keys()) : null));
  const known = starts.filter(s => s !== null);
  const last = Math.max(...known);
  return {
    t: days.map(d => have[0].get(d)!.t),
    values: byDay.map(m => m && days.map(d => (m.get(d)!.close / m.get(days[0])!.close) * 100)),
    late: last - Math.min(...known) > 14 ? starts.indexOf(last) : null,
  };
}

/** Companies to set beside the ones chosen: the largest in the same sector, without those already there. */
export function suggest(peers: StockOut[], chosen: string[], limit = 5): StockOut[] {
  return peers.filter(p => !chosen.includes(p.symbol)).sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0)).slice(0, limit);
}
