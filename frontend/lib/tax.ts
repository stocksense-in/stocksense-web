// What a sale would leave after capital gains tax: listed shares and mutual funds, for a person living in India,
// by the rules of the day of each sale and of its financial year. Those are in lib/rules.ts, the one place where a rate, an
// amount or a holding period is written; here is only how they are applied. Every function that needs them takes the day.
//
// Not counted, and said so wherever a figure is shown: surcharge (only on very high incomes), the part of the
// basic exemption limit someone's other income leaves unused, losses brought from earlier years, fund exit loads,
// and shares or units bought before 1 February 2018, for which an older rule can lower the gain.
import type { Portfolio, Trade } from './paper';
import { sttRate } from './paperBook.ts';
import { dayInIndia, nextFrom, rulesOfYear, rulesOn, TEXT_DAY, yearOf, type TaxYear } from './rules.ts';
import { bondsOnly } from './fundTime.ts';

export { dayInIndia, yearOf, type TaxYear } from './rules.ts';

/** The income tax rates to choose from, in %, in the financial year of this day. */
export const slabsOn = (day: string): number[] => rulesOfYear(day).slabs;
/** The top rate, so that a guess never makes the tax look smaller than it may be. */
export const DEFAULT_SLAB = Math.max(...rulesOn(TEXT_DAY).slabs);

/** How something is taxed. `equity`: listed shares, and funds that hold 65% or more in Indian ones. `debt`: funds with
 *  more than 65% in bonds. `other`: the rest, such as gold and overseas funds. `listed`: what would be `other`, but trades
 *  on an exchange, as gold, silver and foreign ETFs do: long-term as soon as shares are, not as late as the funds of the same kind.
 *  `listedDebt`: the same for bond ETFs, which matters for units from before April 2023; later ones are never long-term either way. */
export type TaxKind = 'equity' | 'debt' | 'other' | 'listed' | 'listedDebt';
export type Term = 'short' | 'long';

/** `day` is the day of the sale; without one, the day the year is looked at. */
export interface Gain { kind: TaxKind; term: Term; gain: number; day?: string }

const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const IST_MS = 5.5 * 3_600_000;

const ABROAD = /\b(US|U\.S\.|USA|America\w*|NYSE|NASDAQ|FANG|S&P|Global|World|International|Overseas|China|Chinese|Hang Seng|Taiwan|Japan|Asean|Asia\w*|Europe\w*|Brazil|Emerging Markets?|MSCI(?! India))\b/i;
const METAL = /\b(gold|silver)\b/i;

/** How a fund is taxed, from its SEBI category; null where funds of that category differ, so it can't be told. */
export function fundKind(category: string | null | undefined, name = ''): TaxKind | null {
  const c = (category ?? '').toLowerCase();
  if (!c) return null;
  if (c === 'fof overseas') return 'other';
  if (c === 'fof domestic') return METAL.test(name) || ABROAD.test(name) ? 'other' : null;
  if (c === 'index fund (debt)' || bondsOnly({ name, group: '', category: category ?? '' })) return 'debt';
  if (c === 'index fund (equity)') return ABROAD.test(name) ? 'other' : 'equity';
  if (['aggressive hybrid', 'arbitrage', 'equity savings'].includes(c)) return 'equity';
  if (c === 'balanced hybrid') return 'other';
  if (c === 'conservative hybrid') return 'debt';
  if (['contra', 'dividend yield', 'elss (tax saver)', 'flexi cap', 'focused', 'large & mid cap', 'large cap', 'mid cap', 'multi cap',
    'sectoral/thematic', 'small cap', 'value'].includes(c)) return ABROAD.test(name) ? null : 'equity';
  if (['10-year constant maturity gilt', 'banking and psu', 'corporate bond', 'credit risk', 'dynamic term', 'floating rate', 'gilt', 'liquid',
    'long term', 'medium term', 'medium to long term', 'money market', 'overnight', 'sectoral debt', 'short term', 'ultra short term',
    'ultra short to short term'].includes(c)) return 'debt';
  return null; // balanced advantage, multi asset, retirement, life cycle: the mix decides, and it can change
}

// ── dates ───────────────────────────────────────────────────────────────────

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** The day after this many months have passed. */
function dayAfter(bought: string, months: number): string {
  const [y, m, d] = bought.split('-').map(Number), month = m - 1 + months;
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return iso(y, month, Math.min(d, last) + 1);
}
/** The same by the rules of one day; null for debt funds and bond ETFs bought since April 2023, which never become long-term. */
function longBy(bought: string, kind: TaxKind, day: string): string | null {
  const r = rulesOn(day);
  if ((kind === 'debt' || kind === 'listedDebt') && bought >= r.debtFrom) return null;
  return dayAfter(bought, kind === 'equity' ? r.months.equity : kind === 'listed' || kind === 'listedDebt' ? r.monthsListed : r.months.other);
}

export const termOf = (bought: string, sold: string, kind: TaxKind): Term => {
  const from = longBy(bought, kind, sold);
  return from !== null && sold >= from ? 'long' : 'short';
};

/** The first day on which a sale counts as long-term, as seen from `day`: later rules count once they begin. */
export function longFrom(bought: string, kind: TaxKind, day: string): string | null {
  for (let start = day; ;) {
    const from = longBy(bought, kind, start), next = nextFrom(start);
    if (from !== null && (next === null || from < next)) return from > start || start === day ? from : start;
    if (next === null) return null;
    start = next;
  }
}

// ── a year's tax ────────────────────────────────────────────────────────────

export interface YearTax {
  short: number;        // ₹ of short-term gains less losses, before losses are set against anything else
  long: number;
  exemptUsed: number;   // of the year's tax-free amount
  exemptLeft: number;
  tax: number;          // with cess
  slabGains: number;    // ₹ taxed at the slab rate
  carry: { short: number; long: number }; // losses left over, which a tax return filed on time can carry forward
}

/** Gains that are taxed at one rate. */
interface Pot { rate: number; sum: number }

/** Tax on the gains and losses of the financial year `day` is in, each at the rate of the day it was sold. A short-term loss is set
 *  against any gain, a long-term one only against long-term gains; each goes first where it saves most. The rebate on small incomes
 *  doesn't cover these rates, so it isn't used. */
export function yearTax(gains: Gain[], slab: number, day: string): YearTax {
  const year = rulesOfYear(day);
  /** The dearest first; most years have one rate for each kind, and so one pot. */
  const pots = (f: (g: Gain) => boolean, rate: (g: Gain) => number): Pot[] => {
    const by = new Map<number, number>();
    for (const g of gains) if (f(g)) by.set(rate(g), (by.get(rate(g)) ?? 0) + g.gain);
    return [...by].map(([r, sum]) => ({ rate: r, sum })).sort((a, b) => b.rate - a.rate);
  };
  const on = (g: Gain) => rulesOn(g.day ?? day);
  const shares = pots(g => g.term === 'short' && g.kind === 'equity', g => on(g).short), slabbed = pots(g => g.term === 'short' && g.kind !== 'equity', () => slab / 100);
  const longShares = pots(g => g.term === 'long' && g.kind === 'equity', g => on(g).long), longOther = pots(g => g.term === 'long' && g.kind !== 'equity', g => on(g).longOther);
  const total = (...ps: Pot[][]) => ps.flat().reduce((s, p) => s + p.sum, 0);
  const short = total(shares, slabbed), long = total(longShares, longOther);
  const losses = (ps: Pot[]) => { let lost = 0; for (const p of ps) if (p.sum < 0) { lost -= p.sum; p.sum = 0; } return lost; };
  let lostShort = losses([...shares, ...slabbed]), lostLong = losses([...longShares, ...longOther]);
  const cut = (ps: Pot[], loss: number): number => { for (const p of ps) { const x = Math.min(p.sum, loss); p.sum -= x; loss -= x; } return loss; };
  lostLong = cut([...longOther, ...longShares], lostLong);
  lostShort = cut([...[...shares, ...slabbed].sort((a, b) => b.rate - a.rate), ...longOther, ...longShares], lostShort);
  const exemptUsed = Math.min(total(longShares), year.exempt);
  // Long-term gains at one rate are added up before the rate is applied, whatever they came from. The free part goes where it is highest.
  const longAt = [...new Set([...longOther, ...longShares].map(p => p.rate))].sort((a, b) => b - a);
  let free = exemptUsed;
  const longTax = longAt.reduce((s, rate) => {
    const at = (ps: Pot[]) => ps.find(p => p.rate === rate)?.sum ?? 0, here = Math.min(at(longShares), free);
    free -= here;
    return s + (at(longOther) + at(longShares) - here) * rate;
  }, 0);
  const base = shares.reduce((s, p) => s + p.sum * p.rate, 0) + total(slabbed) * slab / 100 + longTax;
  return { short: r2(short), long: r2(long), exemptUsed: r2(exemptUsed), exemptLeft: r2(year.exempt - exemptUsed), tax: r2(base * (1 + year.cess)),
    slabGains: r2(total(slabbed)), carry: { short: r2(lostShort), long: r2(lostLong) } };
}

/** Tax if all of a gain were taken at once on this day, held for the longer and for the shorter time, with no other sales that year.
 *  Null where the slab rate decides, or there is no gain. */
export function taxRange(gain: number, kind: TaxKind | null, day: string): { long: number; short: number } | null {
  if (kind !== 'equity' || !(gain > 0)) return null;
  const at = (term: Term) => yearTax([{ kind, term, gain }], DEFAULT_SLAB, day).tax;
  return { long: at('long'), short: at('short') };
}

// ── lots ────────────────────────────────────────────────────────────────────

/** Shares or units bought together. `cost` and `fees` are for one share; fees leave out STT. */
export interface Lot { day: string; qty: number; cost: number; fees: number; free?: true }

/** The part of a sale that came from one lot. */
export interface Part extends Gain { bought: string; qty: number; value: number; cost: number; fees: number; longFrom: string | null; free?: true }

/** The oldest shares leave first, as the law has it for a demat account and for fund units. */
export function take(lots: Lot[], qty: number): { taken: Lot[]; left: Lot[]; short: number } {
  const taken: Lot[] = [], left: Lot[] = [];
  let need = qty;
  for (const lot of lots) {
    const n = Math.min(lot.qty, need);
    if (n > 1e-6) taken.push({ ...lot, qty: r6(n) });
    if (lot.qty - n > 1e-6) left.push({ ...lot, qty: r6(lot.qty - n) });
    need = r6(need - n);
  }
  return { taken, left, short: Math.max(0, need) };
}

/** What each lot made at this price. `fees` is what the sale cost in charges, STT left out. */
export function partsOf(taken: Lot[], price: number, fees: number, day: string, kind: TaxKind): Part[] {
  const all = taken.reduce((s, l) => s + l.qty, 0);
  return taken.map(l => {
    const value = l.qty * price, cost = l.qty * l.cost, paid = l.qty * l.fees + (all ? fees * l.qty / all : 0);
    return { kind, term: termOf(l.day, day, kind), bought: l.day, qty: l.qty, value: r2(value), cost: r2(cost), fees: r2(paid), gain: r2(value - cost - paid),
      longFrom: longFrom(l.day, kind, day), day, ...(l.free && { free: true as const }) };
  });
}

/** Charges on a delivery trade of this day that count against the gain: all of them but STT, whose rate for an ETF is another. */
export const deductible = (charges: number, value: number, day: string, stt = rulesOn(day).stt): number => Math.max(0, r2(charges - r2(value * stt)));

export interface SaleTax {
  tax: number;          // ₹ this sale adds to the year's tax; below 0 when its loss lowers the tax on other gains
  keep: number;         // ₹ left of what the sale pays in
  waits: Wait[];
}
export interface Wait { from: string; qty: number; saving: number; fall: number } // fall: % drop in price that costs as much

/** What a sale adds to the year's tax, and what waiting would change if the price stayed the same. `earlier` are the
 *  year's other gains and losses; a wait into a later financial year starts from a fresh exemption and none of them. */
export function saleTax(parts: Part[], got: number, earlier: Gain[], slab: number, today: string): SaleTax {
  const adds = (mine: Gain[], others: Gain[], day: string) => r2(yearTax([...others, ...mine], slab, day).tax - yearTax(others, slab, day).tax);
  const tax = adds(parts, earlier, today);
  const value = parts.reduce((s, x) => s + x.value, 0);
  const dates = [...new Set(parts.flatMap(x => (x.term === 'short' && x.gain > 0 && x.longFrom ? [x.longFrom] : [])))].sort();
  const waits = dates.flatMap(from => {
    const then = parts.map(x => ({ ...x, day: from, term: termOf(x.bought, from, x.kind) }));
    const saving = r2(tax - adds(then, yearOf(from).start === yearOf(today).start ? earlier : [], from));
    const qty = r6(then.reduce((s, x, i) => s + (x.term === 'long' && parts[i].term === 'short' ? x.qty : 0), 0));
    return saving >= 1 && value > 0 ? [{ from, qty, saving, fall: saving / value * 100 }] : [];
  });
  return { tax, keep: r2(got - Math.max(0, tax)), waits };
}

// ── the practice portfolio ──────────────────────────────────────────────────

export const fundKey = (code: number): string => `fund:${code}`;

/** One thing owned or sold. `lots` is null when the trades kept don't explain what is held. */
export interface History { key: string; name: string; kind: TaxKind | null; lots: Lot[] | null; sales: { id: number; day: string; parts: Part[] | null }[] }

const pricedOn = (t: Trade) => t.sharesDay ?? t.priceDay ?? new Date(Date.parse(t.at) + IST_MS - 15.5 * 3_600_000).toISOString().slice(0, 10);

/** Every purchase still held and every sale by lot, from the trades and the splits and bonuses since. */
export function practiceHistory(p: Portfolio): History[] {
  const out: History[] = [];
  for (const symbol of new Set([...p.positions.map(x => x.symbol), ...p.trades.map(t => t.symbol)])) {
    const held = p.positions.find(x => x.symbol === symbol);
    const etf = held?.etf ?? p.trades.find(t => t.symbol === symbol && t.etf)?.etf, kind: TaxKind | null = !etf ? 'equity' : etf === 'unsure' ? null : etf;
    const h: History = { key: symbol, name: held?.name ?? p.applied?.find(a => a.symbol === symbol)?.name ?? symbol, kind, lots: null, sales: [] };
    let lots: Lot[] | null = [];
    const events = [
      ...p.trades.filter(t => t.symbol === symbol).map(t => ({ day: pricedOn(t), order: t.id, trade: t, action: null })),
      // On an ex-date the shares held before it change first, and that day's trades are at the new price.
      ...(p.applied ?? []).filter(a => a.symbol === symbol && a.shares).map(a => ({ day: a.exDate, order: 0, trade: null, action: a })),
    ].sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order);
    for (const { trade: t, action: a } of events) {
      if (t?.side === 'BUY') lots?.push({ day: dayInIndia(t.at), qty: t.qty, cost: t.price, fees: deductible(t.charges, t.qty * t.price, dayInIndia(t.at), sttRate('BUY', dayInIndia(t.at), etf)) / t.qty });
      else if (t) {
        const day = dayInIndia(t.at), sold: ReturnType<typeof take> | null = lots && take(lots, t.qty);
        if (sold?.short) lots = null;
        else if (sold) lots = sold.left;
        h.sales.push({ id: t.id, day, parts: lots && sold && kind ? partsOf(sold.taken, t.price, deductible(t.charges, t.qty * t.price, day, sttRate('SELL', day, etf)), day, kind) : null });
      } else if (a && lots) {
        const now = lots.reduce((s, l) => s + l.qty, 0);
        if (a.bonus == null || now < a.before) { lots = null; continue; }
        // Shares sold on or after the ex-date, but before it was applied here, left as they were: the oldest ones.
        const { taken: gone, left } = take(lots, now - a.before);
        const split = (a.shares as number) / a.bonus;
        let mine = left.map(l => ({ ...l, qty: r6(l.qty * split), cost: l.cost / split, fees: l.fees / split }));
        const whole = a.before + a.added, old = mine.reduce((s, l) => s + l.qty, 0);
        // A bonus share costs nothing and starts its own clock. A part of a share was paid out in cash.
        if (whole > old + 1e-6) mine.push({ day: a.exDate, qty: r6(whole - old), cost: 0, fees: 0, free: true });
        else mine = take(mine, old - whole).left;
        lots = [...gone, ...mine];
      }
    }
    const sum = lots?.reduce((s, l) => s + l.qty, 0) ?? 0;
    h.lots = lots && Math.abs(sum - (held?.qty ?? 0)) < 1e-3 ? lots : null;
    out.push(h);
  }
  for (const code of new Set([...(p.funds ?? []).map(f => f.code), ...(p.fundTrades ?? []).map(t => t.code)])) {
    const held = p.funds?.find(f => f.code === code), trades = (p.fundTrades ?? []).filter(t => t.code === code).sort((a, b) => a.id - b.id);
    const name = held?.name ?? trades[0].name, category = held?.category ?? trades.find(t => t.category)?.category;
    const kind = fundKind(category, name);
    const h: History = { key: fundKey(code), name, kind, lots: null, sales: [] };
    let lots: Lot[] | null = [];
    for (const t of trades) {
      const day = dayInIndia(t.at);
      // The amount paid, over the units it bought: a NAV times rounded units is a few paise off.
      if (t.side === 'BUY') { lots?.push({ day, qty: t.units, cost: (t.amount - t.charges) / t.units, fees: t.charges / t.units }); continue; }
      const sold: ReturnType<typeof take> | null = lots && take(lots, t.units);
      if (sold && sold.short > 0.001) lots = null;
      else if (sold) lots = sold.left.filter(l => l.qty * t.nav >= 0.01);
      h.sales.push({ id: t.id, day, parts: lots && sold && kind ? partsOf(sold.taken, t.nav, 0, day, kind) : null });
    }
    const sum = lots?.reduce((s, l) => s + l.qty, 0) ?? 0;
    h.lots = lots && Math.abs(sum - (held?.units ?? 0)) < 0.01 ? lots : null;
    out.push(h);
  }
  return out;
}

/** A year's sales: the gains that could be worked out, and the names of those that couldn't. `cut` is set when older
 *  trades of this year are no longer in the log. */
export function soldIn(p: Portfolio, history: History[], year: TaxYear): { sales: { id: number; name: string; day: string; parts: Part[] }[]; unknown: string[]; cut: boolean } {
  const mine = history.flatMap(h => h.sales.filter(s => s.day >= year.start && s.day <= year.end).map(s => ({ ...s, name: h.name })));
  const first = [...p.trades, ...(p.fundTrades ?? [])].sort((a, b) => a.id - b.id)[0];
  return {
    sales: mine.flatMap(s => (s.parts ? [{ ...s, parts: s.parts }] : [])).sort((a, b) => b.id - a.id),
    unknown: [...new Set(mine.filter(s => !s.parts).map(s => s.name))],
    cut: !!first && first.id !== 1 && dayInIndia(first.at) >= year.start,
  };
}

export type SaleBill = { ok: true; kind: TaxKind; parts: Part[]; sale: SaleTax; partial: boolean; counted: boolean }
  | { ok: false; why: 'history' | 'kind' };

/** Tax on selling `qty` of one thing now. `got` is what the sale pays in after `charges`. `partial`: some of this year's
 *  other sales couldn't be counted. `counted`: some were. */
export function practiceSale(p: Portfolio, key: string, o: { qty: number; price: number; charges: number; got: number }, slab: number, today: string): SaleBill {
  const history = practiceHistory(p), h = history.find(x => x.key === key);
  if (h && !h.kind) return { ok: false, why: 'kind' };
  const cut = h?.lots ? take(h.lots, o.qty) : null;
  if (!h?.kind || !cut || cut.short > 0.01) return { ok: false, why: 'history' };
  const fund = key.startsWith('fund:'), etf = p.positions.find(x => x.symbol === key)?.etf;
  const parts = partsOf(cut.taken, o.price, fund ? 0 : deductible(o.charges, o.qty * o.price, today, sttRate('SELL', today, etf)), today, h.kind);
  const year = soldIn(p, history, yearOf(today)), earlier = year.sales.flatMap(s => s.parts);
  return { ok: true, kind: h.kind, parts, sale: saleTax(parts, o.got, earlier, slab, today), partial: year.cut || year.unknown.length > 0, counted: earlier.length > 0 };
}

/** One purchase still held, at today's price. */
export interface Holding { key: string; name: string; parts: Part[] }

/** What selling everything today would make, by purchase, with the ordinary selling charges left out; and the names of
 *  what can't be worked out. `price` gives null while a price is missing. */
export function heldNow(history: History[], price: (key: string) => number | null, today: string): { holdings: Holding[]; unknown: { name: string; why: 'history' | 'kind' | 'price' }[] } {
  const holdings: Holding[] = [], unknown: { name: string; why: 'history' | 'kind' | 'price' }[] = [];
  for (const h of history) {
    if (h.lots && !h.lots.length) continue;
    const at = price(h.key);
    if (!h.kind) unknown.push({ name: h.name, why: 'kind' });
    else if (!h.lots) unknown.push({ name: h.name, why: 'history' });
    else if (!at) unknown.push({ name: h.name, why: 'price' });
    else holdings.push({ key: h.key, name: h.name, parts: partsOf(h.lots, at, 0, today, h.kind) });
  }
  return { holdings, unknown };
}
