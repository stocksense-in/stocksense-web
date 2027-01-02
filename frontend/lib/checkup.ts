// Portfolio check-up: what someone already owns (stocks, mutual funds, cash), what it is worth now,
// how concentrated it is, and how its mix compares with the goal planner's. What is saved is in lib/holdings.ts,
// what each holding is worth in lib/worth.ts, and how a fund is judged in lib/fundVerdict.ts: other pages need those and not the findings.
// Pure functions, so `npm test` runs them (lib/checkup.test.ts). The page passes in what the
// other modules decide (lib/goals.ts mix(), lib/funds.ts pickFunds()) rather than this file
// repeating their rules. Everything here describes; nothing says to buy or sell.
import type { Item } from './bringIn';
import type { FundVerdict } from './fundVerdict';
import type { Mix } from './goals';
import type { BuyNote } from './notes';
import type { Portfolio } from './paper';
import { gapLevel, gapWords, size, tracksOf } from './etfHeld.ts';
import type { Ease, EtfQuote } from './etfHeld.ts';
import { addEtf, addFund, addStock, emptyHoldings, finite, isDemat, MAX_RUPEES } from './holdings.ts';
import type { DematHolding, FundHolding, Holding, HoldingsState } from './holdings.ts';
import { fmtDate } from './dates.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';
import { count, monthYear, pct as rate, time } from './rulesWords.ts';
import type { Horizon } from './profile';
import type { TaxKind } from './tax';
import type { FundQuote, Row } from './worth';

export * from './fundVerdict.ts';
export { addEtf, addFund, addStock, emptyHoldings, isDemat, MAX_HOLDINGS, parse, setBought } from './holdings.ts';
export type { DematHolding, EtfHolding, FundHolding, Holding, HoldingsState, StockHolding } from './holdings.ts';
export * from './worth.ts';

/** Puts right which plan of its fund a holding is. Nothing changes when the other plan is in the list already. */
export function setPlan(s: HoldingsState, id: number, plan: 'direct' | 'regular'): HoldingsState {
  const h = s.holdings.find(x => x.id === id), to = plan === 'regular' ? plan : undefined;
  if (h?.kind !== 'fund' || h.plan === to || s.holdings.some(x => x.kind === 'fund' && x.code === h.code && x.plan === to)) return s;
  const next: FundHolding = { ...h };
  delete next.plan;
  return { ...s, holdings: s.holdings.map(x => (x.id === id ? { ...next, ...(to && { plan: to }) } : x)) };
}

/** Writes, replaces or takes away (null) why a holding was bought. */
export function setNote(s: HoldingsState, id: number, note: BuyNote | null): HoldingsState {
  return { ...s, holdings: s.holdings.map(h => { if (h.id !== id || h.kind !== 'stock') return h; const out = { ...h }; delete out.note; return note ? { ...out, note } : out; }) };
}

export function removeHolding(s: HoldingsState, id: number): HoldingsState {
  return { ...s, holdings: s.holdings.filter(h => h.id !== id) };
}

export function setCash(s: HoldingsState, cash: number): HoldingsState {
  const out = { ...s, cash: finite(cash, 0, MAX_RUPEES) ? cash : 0 };
  delete out.cashFrom; // typed in, so real
  return out;
}

/** Whether the list is everything someone owns: the spread is judged from the first holding once it is. */
export function setComplete(s: HoldingsState, complete: boolean): HoldingsState {
  const out: HoldingsState = { ...s, complete: true };
  if (!complete) delete out.complete;
  return out;
}

/** Real shares and ETFs in the list that bringing in the practice portfolio would replace. */
export function replacedByPaper(s: HoldingsState, p: Portfolio): string[] {
  const practice = new Set(p.positions.map(x => x.symbol.toUpperCase()));
  return s.holdings.flatMap(h => (isDemat(h) && h.from !== 'paper' && practice.has(h.symbol) ? [h.symbol] : []));
}

export const hasVirtual = (s: HoldingsState): boolean =>
  s.cashFrom === 'paper' || s.holdings.some(h => isDemat(h) && h.from === 'paper');

/** The Paper Trading portfolio's shares, ETFs and cash. Importing again updates the same ones rather than
 *  adding them twice; funds and other stocks stay. */
export function importPaper(s: HoldingsState, p: Portfolio): HoldingsState {
  let out = s;
  for (const pos of p.positions) {
    const symbol = pos.symbol.toUpperCase(), kind = pos.etf ? 'etf' as const : 'stock' as const;
    const held = out.holdings.find((h): h is DematHolding => h.kind === kind && h.symbol === symbol);
    if (held) {
      // A note about real shares doesn't pass to the virtual ones that take their place.
      const note = pos.note ?? (held.from === 'paper' ? held.note : undefined);
      const next: DematHolding = { id: held.id, kind, symbol, qty: pos.qty, avg: round2(pos.avgCost), from: 'paper', ...(note && { note }) };
      out = { ...out, holdings: out.holdings.map(h => (h.id === held.id ? next : h)) };
    } else {
      out = (kind === 'etf' ? addEtf : addStock)(out, { symbol, qty: pos.qty, avg: round2(pos.avgCost), from: 'paper', note: pos.note });
    }
  }
  out = setCash(out, p.cash);
  return out.cash > 0 ? { ...out, cashFrom: 'paper' } : out;
}

// ── bringing in a whole list ────────────────────────────────────────────────

const sameHolding = (h: Holding, i: Item | Holding): boolean =>
  (h.kind === 'fund' ? i.kind === 'fund' && h.code === i.code && h.plan === i.plan : h.kind === i.kind && h.symbol === i.symbol);

/** A file has an ETF by today's symbol, and the list may have it by an earlier one. It keeps the one in the list, which a goal may
 *  follow it by, so that it isn't counted twice. */
const asListed = (s: HoldingsState, items: Item[]): Item[] => items.map(i => {
  const held = i.kind === 'etf' && s.holdings.find(h => h.kind === 'etf' && (h.symbol === i.symbol || i.was?.includes(h.symbol)));
  return held && held.kind === 'etf' ? { ...i, symbol: held.symbol } : i;
});
const itemKey = (i: Item) => (i.kind === 'fund' ? `fund ${i.code} ${i.plan ?? ''}` : `${i.kind} ${i.symbol}`);

/** Holdings already in the list that a file has too, by name. Practice shares don't count: real ones take their place. */
export const alreadyIn = (s: HoldingsState, items: Item[]): Item[] =>
  asListed(s, items).filter((i, n, all) => s.holdings.some(h => sameHolding(h, i) && !(isDemat(h) && h.from === 'paper')) && all.findIndex(o => itemKey(o) === itemKey(i)) === n);
/** Those of the list that the file doesn't have. */
export const notIn = (s: HoldingsState, items: Item[]): Holding[] => { const all = asListed(s, items); return s.holdings.filter(h => !all.some(i => sameHolding(h, i))); };

/** `replace`: the list becomes what is in the file. `add`: the rest of the list stays, and what is in both takes the
 *  file's figures (`file`) or gets them added (`sum`). */
export type Bringing = { mode: 'replace' } | { mode: 'add'; both: 'file' | 'sum' };

/** Puts what a file held into the list. Cash stays, except practice cash when the practice shares go. A note on why a
 *  share was bought stays with it, and so does the day it was bought while the number held is the same. `left` names
 *  what couldn't go in: no room, or a fund that one side has in units and the other as a value. */
export function bringInto(s: HoldingsState, read: Item[], how: Bringing): { state: HoldingsState; left: string[] } {
  const items = asListed(s, read);
  const left: string[] = [];
  const put = (to: HoldingsState, i: Item): HoldingsState => {
    const held = to.holdings.find(h => sameHolding(h, i));
    // addFund() lets the newer entry win when the two are measured differently, which here would lose money silently.
    const unlike = i.kind === 'fund' && held?.kind === 'fund' && (i.units === null) !== (held.units === null);
    const next = unlike ? to : i.kind === 'fund' ? addFund(to, i) : (i.kind === 'etf' ? addEtf : addStock)(to, { symbol: i.symbol, qty: i.qty, avg: i.avg });
    if (next === to) left.push(i.name);
    return next;
  };
  const fresh = items.reduce(put, emptyHoldings()); // the same share in two accounts is one holding
  const keep = (h: Holding, old: Holding): Holding => {
    if (h.kind === 'fund') return { ...h, id: old.id, ...(old.bought && old.kind === 'fund' && old.units === h.units && { bought: old.bought }) };
    if (old.kind === 'fund' || old.from === 'paper') return { ...h, id: old.id };
    return { ...h, id: old.id, ...(old.note && { note: old.note }), ...(old.bought && old.qty === h.qty && { bought: old.bought }) };
  };
  if (how.mode === 'replace') {
    let nextId = s.nextId;
    const holdings = fresh.holdings.map(h => { const old = s.holdings.find(x => sameHolding(x, h)); return old ? keep(h, old) : { ...h, id: nextId++ }; });
    const out: HoldingsState = { ...s, holdings, nextId };
    delete out.complete; // said of the old list
    if (out.cashFrom === 'paper') { out.cash = 0; delete out.cashFrom; }
    return { state: out, left };
  }
  let out = s;
  for (const h of fresh.holdings) {
    const old = out.holdings.find(x => sameHolding(x, h));
    if (old && how.both === 'file') out = { ...out, holdings: out.holdings.map(x => (x.id === old.id ? keep(h, old) : x)) };
    else out = put(out, h.kind === 'fund' ? { ...h, plan: h.plan } : { kind: h.kind, symbol: h.symbol, name: items.find(i => sameHolding(h, i))!.name, qty: h.qty, avg: h.avg });
  }
  return { state: out, left };
}

export interface Totals {
  invested: number;   // in the holdings that have a value
  value: number;
  gain: number;
  gainPct: number | null;
  cash: number;
  whole: number;      // value plus cash
  missing: string[];  // holdings without a price or NAV, left out of the figures above
}

export function totals(rs: Row[], cash: number): Totals {
  const priced = rs.filter(r => r.value != null);
  const invested = priced.reduce((a, r) => a + r.invested, 0);
  const value = priced.reduce((a, r) => a + (r.value as number), 0);
  return {
    invested, value, gain: value - invested, gainPct: invested > 0 ? ((value - invested) / invested) * 100 : null,
    cash, whole: value + cash, missing: rs.filter(r => r.value == null).map(r => r.label),
  };
}

// ── concentration ───────────────────────────────────────────────────────────

export type Level = 'ok' | 'watch' | 'high';
export interface Limit { ok: number; high: number }

/** Where each measure stops being comfortable (ok) and becomes a real exposure (high). */
export const LIMITS = {
  /** One company, as a share of everything: at 10% a halving costs the whole 5%. 25% is the line in
   *  Paper Trading's "No single bet" mission (MAX_WEIGHT in lib/paper.ts). */
  stock: { ok: 0.10, high: 0.25 },
  /** The three largest single stocks together. */
  top3Stocks: { ok: 0.40, high: 0.60 },
  /** One sector, through direct stocks, as a share of everything. */
  sector: { ok: 0.25, high: 0.40 },
  /** Distance from the planner's mix, in percentage points of the whole. */
  mix: { ok: 0.05, high: 0.15 },
} satisfies Record<string, Limit>;

export function level(v: number, l: Limit): Level {
  const a = Math.abs(v);
  return a <= l.ok + 1e-9 ? 'ok' : a <= l.high + 1e-9 ? 'watch' : 'high';
}

export interface Concentration {
  biggest: Row | null;      // any holding
  top3: number;             // share of everything in the three largest holdings
  biggestStock: Row | null;
  top3Stocks: number;       // share of everything in the three largest stocks
  stocks: number;
  funds: number;            // mutual funds and ETFs
}

const byValue = (a: Row, b: Row) => (b.value ?? 0) - (a.value ?? 0);
const sumWeight = (rs: Row[]) => rs.reduce((a, r) => a + (r.weight ?? 0), 0);

export function concentration(rs: Row[]): Concentration {
  const priced = rs.filter(r => r.value != null && r.value > 0).sort(byValue);
  const stocks = priced.filter(r => r.kind === 'stock');
  return {
    biggest: priced[0] ?? null, top3: sumWeight(priced.slice(0, 3)),
    biggestStock: stocks[0] ?? null, top3Stocks: sumWeight(stocks.slice(0, 3)),
    stocks: rs.filter(r => r.kind === 'stock').length, funds: rs.filter(r => r.kind !== 'stock').length,
  };
}

export interface SectorShare { sector: string; value: number; share: number; ofStocks: number; symbols: string[] }

/** Direct stocks grouped by sector, largest first, with the ETFs that hold one sector. `share` is of everything; `ofStocks` of what is grouped. */
export function sectorShares(rs: Row[], whole: number): SectorShare[] {
  const stocks = rs.filter(r => (r.kind === 'stock' || (r.kind === 'etf' && r.sector)) && r.value != null && r.value > 0);
  const total = stocks.reduce((a, r) => a + (r.value as number), 0);
  const by = new Map<string, SectorShare>();
  for (const r of stocks) {
    const k = r.sector ?? 'Not classified';
    const s = by.get(k) ?? { sector: k, value: 0, share: 0, ofStocks: 0, symbols: [] };
    s.value += r.value as number;
    s.symbols.push(r.key);
    by.set(k, s);
  }
  return [...by.values()]
    .map(s => ({ ...s, share: whole > 0 ? s.value / whole : 0, ofStocks: total > 0 ? s.value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

// ── the mix, against the goal planner's ─────────────────────────────────────

/** `equityFunds` and `debtFunds` have the ETFs in them. */
export interface AssetMix { stocks: number; equityFunds: number; debtFunds: number; gold: number; cash: number; total: number }

export function assetMix(rs: Row[], cash: number): AssetMix {
  const m = { stocks: 0, equityFunds: 0, debtFunds: 0, gold: 0, cash, total: cash };
  for (const r of rs) {
    if (r.value == null) continue;
    m.total += r.value;
    if (r.kind === 'stock') { m.stocks += r.value; continue; }
    m.equityFunds += r.value * r.split.equity;
    m.debtFunds += r.value * r.split.debt;
    m.gold += r.value * r.split.gold;
  }
  return m;
}

/** The profile's horizon as years for lib/goals.ts mix(). "5+ years" is read as five: a longer horizon
 *  allows more in shares, so the page says so. */
export const HORIZON_YEARS: Record<Horizon, number> = { '3m': 0.25, '1y': 1, '3y': 3, '5y': 5 };

export type Part = 'equity' | 'debt' | 'gold';

export interface Gap {
  part: Part;
  have: number;          // ₹: equity = stocks + equity funds; debt = debt funds + cash
  share: number;         // of everything, 0–1
  target: number;        // the planner's share, 0–1
  targetRupees: number;
  diff: number;          // ₹ have − target (positive: more than the mix suggests)
  pts: number;           // share − target
  level: Level;
}

/** Each part of the mix against the planner's. Cash counts with debt: both are the steady part. */
export function mixGap(m: AssetMix, target: Mix): Gap[] {
  if (m.total <= 0) return [];
  const have: Record<Part, number> = { equity: m.stocks + m.equityFunds, debt: m.debtFunds + m.cash, gold: m.gold };
  return (['equity', 'debt', 'gold'] as const).map(part => {
    const share = have[part] / m.total;
    const targetRupees = target[part] * m.total;
    const pts = share - target[part];
    return { part, have: have[part], share, target: target[part], targetRupees, diff: have[part] - targetRupees, pts, level: level(pts, LIMITS.mix) };
  });
}

// ── what is worth a look ────────────────────────────────────────────────────

/** One company's Before-you-buy checks (lib/checklist.ts), by the holding's id. */
export interface StockResult { id: number; judged: number; failed: { question: string; reason: string }[] }
/** One fund's verdict, by the holding's id. */
export interface FundResult { id: number; miss?: FundVerdict['miss']; passes: boolean; beat: number | null }
/** A share under extra watch at NSE, in the words of lib/extraWatch.ts. `stop`: it can't be sold now, or only once a week. */
export interface WatchResult { id: number; stop: boolean; head: string; means: string[]; why: string[] }

/** An ETF: how far its price was from what it holds, how easily it sells, and when it stopped trading if it has. */
export interface EtfResult { id: number; kind: EtfQuote['kind'] | null; gap: { pct: number; date: string } | null; ease: Ease | null; closed?: string | null }

/** Funds and ETFs that do the same job: two plans of one fund, or two of one kind. `job` is null for the first. `etfs`: how many of them are. */
export interface Overlap { ids: number[]; job: string | null; copies: boolean; etfs?: number }

/** Sector funds bet on different things, and the other groups mix kinds, so those are never said to overlap. */
export function overlaps(s: HoldingsState, funds: Record<number, FundQuote | null | undefined>, etfs: Record<string, EtfQuote | null | undefined> = {}): Overlap[] {
  const by = new Map<string, { ids: number[]; codes: Set<number>; copies: boolean; job: string; etfs: number }>();
  for (const h of s.holdings) {
    if (h.kind === 'etf') {
      const index = etfs[h.symbol]?.follows, key = tracksOf(index ?? null) ?? index;
      if (!key) continue;
      const g = by.get(key) ?? { ids: [], codes: new Set<number>(), copies: true, job: key, etfs: 0 };
      g.ids.push(h.id);
      g.codes.add(-h.id); // never one fund in two plans
      g.etfs++;
      by.set(key, g);
      continue;
    }
    if (h.kind !== 'fund') continue;
    const f = funds[h.code], alike = f && (f.tracks || (['Equity', 'Debt', 'Hybrid'].includes(f.group) && f.category !== 'Sectoral/Thematic'));
    const key = alike ? f.tracks ?? f.category : `one fund ${h.code}`;
    const g = by.get(key) ?? { ids: [], codes: new Set<number>(), copies: !!f?.tracks, job: key, etfs: 0 };
    g.ids.push(h.id);
    g.codes.add(h.code);
    by.set(key, g);
  }
  return [...by.values()].filter(g => g.ids.length > 1).map(g => ({ ids: g.ids, job: g.codes.size === 1 ? null : g.job, copies: g.copies, ...(g.etfs && { etfs: g.etfs }) }));
}

/** What taking money out of a holding would cost, in words. `range` is lib/tax.ts taxRange() on its gain, and `kind` how
 *  that file says it is taxed. `day` ("23 Nov") when the price is an older one, shown late on purpose. */
export function leavingCost(o: { holding: Holding['kind']; gain: number | null; kind: TaxKind | null; range: { long: number; short: number } | null; elss?: boolean; day?: string | null }): string | null {
  if (o.gain == null) return null;
  const r = rulesOn(TEXT_DAY), parts: string[] = [];
  if (o.gain <= 0) parts.push(o.day ? `On ${o.day} it was worth no more than was paid for it, so there was no gain to tax.` : 'It is worth no more than was paid for it, so there is no gain to tax.');
  else if (o.range) parts.push(`Tax falls due only on a sale. If all of it were sold ${o.day ? `at the price of ${o.day}` : 'today'}, the gain of ${money(o.gain)} would bring ${o.range.long < 1 ? 'no tax' : `about ${money(o.range.long)} of tax`} if it was held over ${time(r.months.equity)}, or ${money(o.range.short)} if not, with no other sales this year.`);
  else if (o.kind === 'listed') parts.push(`Tax falls due only on a sale. The gain of ${money(o.gain)} would then be taxed at the rate of your income-tax slab, or at ${rate(r.longOther)} if you held it over ${time(r.monthsListed)}.`);
  else parts.push(o.kind === 'debt' || o.kind === 'listedDebt' ? `Tax falls due only on a sale. The gain of ${money(o.gain)} would then be taxed at the rate of your income-tax slab, if you bought it since ${monthYear(r.debtFrom)}.${o.kind === 'listedDebt' ? ` On units from before that it is ${rate(r.longOther)}, once held over ${time(r.monthsListed)}.` : ''}` : `Tax falls due only on a sale. How the gain of ${money(o.gain)} is taxed depends on what ${o.holding === 'etf' ? 'it' : 'the fund'} holds and for how long you held it.`);
  if (o.holding === 'etf') parts.push('An ETF has no exit load. Brokerage and charges come off, as with shares.');
  if (o.holding === 'fund') parts.push(o.elss ? `ELSS units can’t be taken out until ${count(r.elssYears)} years after each was bought.` : 'Some funds also keep an exit load, up to 3%, from money taken out early. The fund’s own page has its rule.');
  return parts.join(' ');
}

export interface Finding {
  id: string;
  level: Level;
  title: string;    // what we found, with its figure
  reason: string;   // one line: the detail and the range
  range: string;    // why it matters, and where the range is
  usually: string;  // what people usually do about it; never an instruction to sell
  costs?: string;   // what doing something would cost: tax, exit load
  points?: string[]; // more on what it means
  /** For the scale: shares of everything, 0-1, with the comfortable stretch. `label` when it isn't the title's figure. */
  scale?: { value: number; low: number; high: number; max: number; label?: string };
  holding?: number;    // the holding it is about
  holdings?: number[]; // or the several it is about
  /** The finding this one says again in another way: it is then left out of the short list. */
  part?: string;
}

/** Spread says little about a list that has only begun. */
export const SPREAD_FROM = 3;
export const judgesSpread = (holdings: number, complete?: boolean) => holdings >= SPREAD_FROM || (!!complete && holdings > 0);

const whole = (v: number) => `${Math.round(v * 100)}%`;
/** A share as a whole percent, with one decimal when rounding would put it on the line it is past. */
const near = (v: number, line: number) => (whole(v) === whole(line) && Math.abs(v - line) > 1e-9 ? `${(v * 100).toFixed(1)}%` : whole(v));
const scale = (value: number, high: number, low = 0) => ({ value, low, high, max: Math.min(1, Math.max(value, high) * 1.25) });
const money = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
/** About how much, for a sum that is only a guide: two figures are enough. */
const about = (v: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return money(Math.round(v / step) * step); };
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const names = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const PART: Record<Part, string> = { equity: 'shares', debt: 'bonds and cash', gold: 'gold' };
const SPREAD_OUT = 'People usually point new money at other companies or a broad fund, so the share shrinks by itself with no tax to pay.';
/** From this many, companies that miss a check are one finding, not a list that hides everything else. */
const MANY = 3;

/** Every check on the list in reading order, those within their range included: a share that can't be sold, one company,
 *  three companies, one sector, extra watch, the mix, regular plans, funds that overlap, then each holding. */
export function allChecks(o: {
  rows: Row[]; whole: number; gaps: Gap[]; complete?: boolean; stocks: StockResult[]; funds: FundResult[];
  /** Rupees a year each regular plan costs (lib/regular.ts commissions()). */
  regular?: { id: number; label: string; cost: number }[];
  watched?: WatchResult[]; overlaps?: Overlap[]; etfs?: EtfResult[];
  /** What leaving a holding would cost: leavingCost(). */
  cost?: (id: number) => string | null;
}): Finding[] {
  const out: Finding[] = [];
  const label = (id: number) => o.rows.find(r => r.id === id)?.label ?? 'This holding';
  const costs = (id: number | undefined, before = '') => { const c = id === undefined ? null : o.cost?.(id); return c ? { costs: before + c } : {}; };
  const watching = (stop: boolean) => {
    for (const w of o.watched ?? []) {
      if (w.stop !== stop) continue;
      const weight = o.rows.find(r => r.id === w.id)?.weight;
      out.push({
        id: `watch-${w.id}`, level: stop ? 'high' : 'watch', holding: w.id,
        title: `${label(w.id)}: ${w.head}`,
        reason: `${w.means[0]}${weight != null ? ` It is ${weight < 0.005 ? 'under 1%' : whole(weight)} of everything.` : ''}`,
        points: w.means.slice(1),
        range: `${w.why.join(' ')} Ideally none of your shares is on one of these lists, because they can be slow to sell. Being on one doesn’t mean the company did something wrong.`,
        usually: 'People usually read the company’s latest filings and hold off adding more while it is on the list. Some decide how long they are ready to wait if they need the money.',
        ...costs(w.id),
      });
    }
  };
  watching(true);
  if (judgesSpread(o.rows.length, o.complete)) {
    const c = concentration(o.rows);
    const big = c.biggestStock;
    const heavy = o.rows.filter(r => r.kind === 'stock' && level(r.weight ?? 0, LIMITS.stock) !== 'ok').sort(byValue), together = sumWeight(heavy);
    if (big) {
      const v = big.weight ?? 0, one = level(v, LIMITS.stock), several = heavy.length > 1;
      const l: Level = several && together > LIMITS.top3Stocks.high ? 'high' : one, line = v > LIMITS.stock.high ? LIMITS.stock.high : LIMITS.stock.ok;
      out.push({
        id: 'company', level: l, scale: { ...scale(v, LIMITS.stock.ok), ...(several && { label: big.label }) }, ...(several ? { holdings: heavy.map(r => r.id) } : { holding: big.id }),
        title: several ? `${COUNT[heavy.length] ?? heavy.length} companies are ${whole(together)} of everything` : `${l === 'ok' ? 'Your biggest company' : 'One company'} is ${near(v, LIMITS.stock.ok)} of everything`,
        reason: several ? `${names(heavy.slice(0, 3).map(r => `${r.label} ${near(r.weight ?? 0, LIMITS.stock.ok)}`))}${heavy.length > 3 ? `, and ${heavy.length - 3} more` : ''}. Under ${whole(LIMITS.stock.ok)} each is usually comfortable.`
          : `${big.label}. Under ${whole(LIMITS.stock.ok)} is usually comfortable.`,
        range: `${l === 'ok' ? '' : `If ${big.label} halved, you would lose about ${near(v / 2, 0)} of everything. `}Under ${whole(LIMITS.stock.ok)} is usually comfortable: then even if it halves, you lose less than ${whole(LIMITS.stock.ok / 2)}. Over ${whole(LIMITS.stock.high)}, one bad year in that company can set everything back.`,
        usually: l === 'ok' ? SPREAD_OUT : `${SPREAD_OUT} It takes about ${about((big.value as number) / line - o.whole)} of new money elsewhere to bring ${big.label} under ${whole(line)} that way${v > LIMITS.stock.high ? `, and more to bring it under ${whole(LIMITS.stock.ok)}` : ''}, so for most people it is a matter of time.`,
        ...(l !== 'ok' && costs(big.id, several ? `${big.label}: ` : '')),
      });
    }
    const spread = { usually: `${SPREAD_OUT} Selling can mean tax and charges.` };
    if (c.stocks >= 3) {
      const v = c.top3Stocks;
      out.push({
        id: 'three', level: level(v, LIMITS.top3Stocks), scale: scale(v, LIMITS.top3Stocks.ok), ...(heavy.length && { part: 'company' }),
        title: `Your three biggest companies are ${near(v, LIMITS.top3Stocks.ok)} of everything`,
        reason: `Under ${whole(LIMITS.top3Stocks.ok)} is usually comfortable.`,
        range: `Under ${whole(LIMITS.top3Stocks.ok)} is usually comfortable. Over ${whole(LIMITS.top3Stocks.high)}, three companies decide most of the result.`,
        ...spread,
      });
    }
    // One company in a sector is the first check again, so this one waits for two.
    // An ETF of one industry is not a company, so no check before this one has looked at it.
    const narrow = (s: SectorShare) => o.rows.some(r => r.kind === 'etf' && r.sector === s.sector);
    const sector = sectorShares(o.rows, o.whole).find(s => s.sector !== 'Not classified' && (s.symbols.length > 1 || narrow(s)));
    if (sector) {
      const rest = sector.share - sumWeight(heavy.filter(r => sector.symbols.includes(r.key)));
      out.push({
        id: 'sector', level: level(sector.share, LIMITS.sector), scale: scale(sector.share, LIMITS.sector.ok),
        // Over its line only because of the companies named above: nothing new to look at.
        ...(heavy.length && level(rest, LIMITS.sector) === 'ok' && { part: 'company' }),
        title: `${near(sector.share, LIMITS.sector.ok)} is in one sector, ${sector.sector}`,
        reason: `${sector.symbols.join(', ')}. Under ${whole(LIMITS.sector.ok)} is usually comfortable.`,
        range: `Companies in a sector tend to fall together. Under ${whole(LIMITS.sector.ok)} is usually comfortable. This counts the shares you hold directly${narrow(sector) ? ' and ETFs that hold one sector' : ''}, not what your ${narrow(sector) ? 'other ' : ''}funds hold.`,
        usually: 'People usually point new money at companies in other sectors, or a broad fund. Selling can mean tax and charges.',
      });
    }
  }
  watching(false);
  for (const e of o.etfs ?? []) out.push(...etfFindings(e, o.rows.find(r => r.id === e.id), label(e.id), costs(e.id)));
  if (judgesSpread(o.rows.length, o.complete)) {
    // The part furthest from the plan; when two are level, the one that is short, since new money can go there.
    const gap = [...o.gaps].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts) || a.pts - b.pts)[0];
    if (gap) {
      const near5 = Math.round(LIMITS.mix.ok * 100);
      out.push({
        id: 'mix', level: gap.level,
        scale: { value: gap.share, low: Math.max(0, gap.target - LIMITS.mix.ok), high: Math.min(1, gap.target + LIMITS.mix.ok), max: 1 },
        title: gap.level === 'ok' ? 'Your mix is close to your plan' : `${gap.pts < 0 ? 'Less' : 'More'} in ${PART[gap.part]} than your plan`,
        reason: gap.level === 'ok' ? `Every part is within ${near5} points of it.` : `${whole(gap.share)} now, ${whole(gap.target)} planned.`,
        range: `Within ${near5} points of the plan is close enough. The plan comes from the time and risk in your profile, worked out the way the goal planner does it.`,
        usually: 'People usually point new money at the part that is short. Selling can mean tax and exit fees.',
      });
    }
  }
  if (o.regular?.length) {
    const one = o.regular.length === 1, cost = o.regular.reduce((a, r) => a + r.cost, 0);
    const tax = o.cost?.(o.regular[0].id)?.split(' Some funds also')[0];
    out.push({
      id: 'regular', level: 'watch', ...(one ? { holding: o.regular[0].id } : { holdings: o.regular.map(r => r.id) }),
      title: `Your regular ${one ? 'plan costs' : 'plans cost'} about ₹${Math.round(cost).toLocaleString('en-IN')} a year extra`,
      reason: `${o.regular[0].label}${one ? '' : ` and ${o.regular.length - 1} more`}. The direct plan of the same fund has no commission in it.`,
      range: 'This is what you hold, times how much less a year each regular plan has earned than the direct plan of the same fund. The difference pays whoever sold it to you, every year. It can be worth paying when they plan with you and answer when markets fall.',
      usually: 'People who get no such help usually start new SIPs in the direct plan, and leave the old units until they have looked at the tax on moving them.',
      ...(tax && { costs: `Starting new SIPs in the direct plan costs nothing. Moving the old units counts as a sale. ${one ? '' : `${o.regular[0].label}: `}${tax} Funds stopped charging an exit load for this move in April 2025.` }),
    });
  }
  for (const g of o.overlaps ?? []) {
    const n = g.ids.length, held = g.ids.map(label), both = n === 2 ? 'Both' : 'All';
    out.push({
      id: `overlap-${g.ids[0]}`, level: 'watch', holdings: g.ids,
      title: g.job === null ? 'You hold one fund in both its plans' : `${COUNT[n] ?? n} of your ${!g.etfs ? 'funds' : g.etfs === n ? 'ETFs' : 'funds and ETFs'} do the same job`,
      reason: `${names(held)}. ${g.job === null ? 'They own the same things.' : g.copies ? `${both} ${g.etfs && /^(Gold|Silver)$/.test(g.job) ? `follow the price of ${g.job.toLowerCase()}` : `copy ${g.job}`}.` : `${both} are ${g.job} funds.`} Ideally one for each job.`,
      range: g.job === null ? 'The regular and the direct plan of a fund own exactly the same things, so the second spreads nothing. The regular one earns less, by its commission.'
        : g.copies ? `Funds that copy ${g.job} own the same things in the same amounts, so a second one spreads nothing.`
        : `Funds of one kind choose from the same part of the market, so their biggest holdings often repeat and they tend to fall together. A second one spreads less than it seems. It does lower the risk that one manager has a bad few years.`,
      usually: 'People usually keep what they have and point new money at one of them. Holding both does no harm by itself: a fund charges a part of what is in it, so two cost no more than one.',
      ...costs(g.ids[1], `Putting them together means taking money out of one. ${held[1]}: `),
    });
  }
  for (const f of [...o.funds].sort((a, b) => (a.beat ?? 101) - (b.beat ?? 101))) {
    if (f.miss === 'new') continue; // too new to judge: said on its row, and not a warning
    const beat = f.beat == null ? null : pct(f.beat, 0);
    const line = beat ? `Ahead in ${beat} of 3-year stretches. Over 50% is the usual line.` : 'It passes the goal planner’s rule for its kind.';
    out.push({
      id: `fund-${f.id}`, level: f.passes ? 'ok' : 'watch', holding: f.id,
      title: f.passes ? `${label(f.id)} passes the planner’s checks`
        : f.miss === 'fell' ? `${label(f.id)} once lost money it had lent` : (f.beat ?? 0) < 50 ? `${label(f.id)} has been behind similar funds more often than not` : `${label(f.id)} has been ahead of similar funds only half of the time`,
      reason: f.miss === 'fell' ? 'It fell further than interest rates alone move a bond fund.' : line,
      range: f.miss === 'fell' ? 'When a borrower fails to pay, a bond fund writes the loan off and its value drops at once. Some of that money can come back years later. Funds of government bonds and strong companies rarely fall more than 5%.' : 'We look at every 3-year stretch in the fund’s history and count how often it did better than the middle fund of its kind. Over half is the usual line; over 60% is a strong record.',
      usually: 'People usually compare it with similar funds before putting in more.',
      ...(!f.passes && costs(f.id)),
    });
  }
  const missing = o.stocks.filter(s => s.judged && s.failed.length).sort((a, b) => b.failed.length - a.failed.length), many = missing.length >= MANY;
  const seven = 'These are the seven questions StockSense asks before anyone buys a share. Ideally none are missed. A miss is a question to look into, not a verdict on the company.';
  if (many) {
    const worst = missing[0], judged = o.stocks.filter(s => s.judged).length;
    out.push({
      id: 'stocks', level: 'watch', holdings: missing.map(s => s.id),
      title: `${missing.length} of your ${judged} companies miss at least one check`,
      reason: `Most: ${label(worst.id)}, ${worst.failed.length} of ${worst.judged}. Ideally none.`,
      range: `${seven} Most lists have a few.`,
      usually: 'People usually start with the company that misses most, or the one with most of their money in it, and hold off adding more until they understand the miss.',
    });
  }
  for (const s of [...missing, ...o.stocks.filter(s => s.judged && !s.failed.length)]) {
    const n = s.failed.length;
    out.push({
      id: `stock-${s.id}`, level: n ? 'watch' : 'ok', holding: s.id, ...(n && many && { part: 'stocks' }),
      title: n ? `${label(s.id)} misses ${n} of ${s.judged} checks` : `${label(s.id)} misses none of its ${s.judged} checks`,
      reason: n ? `${s.failed[0].question.replace(/[^?.]$/, '$&.')}${n > 1 ? ` And ${n - 1} more.` : ''} Ideally none.` : 'None missed is what you’d hope for. It doesn’t say the price will rise.',
      range: seven,
      usually: 'People usually read up on the missed check first, and hold off adding more until they understand it.',
    });
  }
  return out;
}

/** An ETF is judged by what its page warns of: a price far from what it holds, few buyers, or no market at all. */
function etfFindings(e: EtfResult, r: Row | undefined, label: string, costs: { costs?: string }): Finding[] {
  const out: Finding[] = [], g = e.gap;
  if (e.closed) {
    return [{ id: `etf-closed-${e.id}`, level: 'watch', holding: e.id, title: `${label} no longer trades on NSE`, reason: `Its last day was ${fmtDate(e.closed)}, so it has no price here and is left out of your total.`,
      range: 'An ETF that closes pays out the value of its units. One that joins another is exchanged for units of that one.',
      usually: 'People usually look for the fund house’s letter or email about it, check that the money or the new units arrived, and then put their list right.' }];
  }
  if (g && gapLevel(g.pct) === 'warn') {
    const over = g.pct > 0, lost = r?.value != null ? r.value * (g.pct / (100 + g.pct)) : null;
    out.push({
      id: `etf-gap-${e.id}`, level: 'watch', holding: e.id, title: `${label} was priced ${gapWords(g.pct)} what it holds`,
      reason: over ? `${lost === null ? 'Its price' : `About ${about(lost)} of what it is worth to you`} is that gap, not ${e.kind === 'gold' || e.kind === 'silver' ? e.kind : 'anything it owns'}. Under 2% is usual.` : 'Selling then brought less than the units hold. Under 2% is usual.',
      range: over ? `On ${fmtDate(g.date)} buyers paid ${size(g.pct)} more than the units were worth. The gap can shrink or go at any time, and then the price falls by that much even if nothing it holds has moved.`
        : `On ${fmtDate(g.date)} the price was ${size(g.pct)} under the value of a unit. Whoever sells while the gap is open gives that part away. It can close, and it can also stay.`,
      usually: over ? 'People usually hold off buying more while the gap is open. Whoever buys now pays the extra, and whoever sells now is paid it.' : 'People who can wait usually look at the gap again before they sell, and use a limit order, which names the lowest price they accept.',
      ...costs,
    });
  }
  if (e.ease === 'hard') {
    out.push({
      id: `etf-ease-${e.id}`, level: 'watch', holding: e.id, title: `${label} is hardly traded`, reason: 'It can be slow to sell, or sell below its price here.',
      range: 'The price of an ETF is what somebody last paid for it. When few people trade, that can be old, and the next buyer may offer much less.',
      usually: 'People usually sell such a one in small parts with a limit order, which names the lowest price they accept, and leave themselves some days for it.',
    });
  }
  return out;
}

/** What is outside its range, most serious first; within a level, in the order of allChecks. A check that only repeats
 *  another finding is left to the full list, so that one cause doesn't crowd out the rest. */
export function findings(checks: Finding[]): Finding[] {
  const said = (c: Finding) => !(c.part && checks.some(x => x.id === c.part && x.level !== 'ok'));
  return [...checks.filter(c => c.level === 'high' && said(c)), ...checks.filter(c => c.level === 'watch' && said(c))];
}

// ── small helpers ───────────────────────────────────────────────────────────

const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
