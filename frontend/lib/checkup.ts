// Portfolio check-up: what someone already owns (stocks, mutual funds, cash), what it is worth now,
// how concentrated it is, and how its mix compares with the goal planner's. Pure functions with
// only type imports, so `npm test` runs them (lib/checkup.test.ts). The page passes in what the
// other modules decide (lib/goals.ts mix(), lib/funds.ts pickFunds()) rather than this file
// repeating their rules. Everything here describes; nothing says to buy or sell.
import type { Fund, FundQuery, Pick as FundPick } from './funds';
import type { Mix } from './goals';
import type { BuyNote } from './notes';
import type { Portfolio } from './paper';
import type { Horizon } from './profile';

// ── what is stored ──────────────────────────────────────────────────────────

/** `from` marks shares brought in from Paper Trading, so virtual holdings can be told from real ones.
 *  Holdings saved before it existed have none, and count as real. `note` is why it was bought: read it with
 *  readNote() (lib/notes.ts), since it is kept here as it was saved. */
export interface StockHolding { id: number; kind: 'stock'; symbol: string; qty: number; avg: number; from?: 'paper'; bought?: string; note?: BuyNote }
/** `bought` (ISO day) is only there when someone gave it, for the tax sketch: all of it bought that day.
 *  A fund is valued from `units` × the latest NAV when units are known, else from the `value` entered.
 *  `plan` is only there for a regular plan. `code` is the direct plan's either way: the fund's page, its checks and
 *  its place in the mix are the same for both, and lists saved before there was a `plan` are direct plans. */
export interface FundHolding { id: number; kind: 'fund'; code: number; name: string; invested: number; units: number | null; value: number | null; bought?: string; plan?: 'regular' }
export type Holding = StockHolding | FundHolding;

/** `cashFrom` marks virtual cash the same way; `complete` is set when someone says the list is everything they own. */
export interface HoldingsState { version: 1; holdings: Holding[]; cash: number; nextId: number; cashFrom?: 'paper'; complete?: true }

export const MAX_HOLDINGS = 50;
const MAX_RUPEES = 1e11;
const SYMBOL_RE = /^[A-Z0-9&_-]{1,20}$/;

export function emptyHoldings(): HoldingsState {
  return { version: 1, holdings: [], cash: 0, nextId: 1 };
}

const finite = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Add shares; a symbol already held becomes one holding with the combined quantity and average price,
 *  the way a broker's holdings page shows it. Real and virtual shares are never added together: the
 *  newer entry takes the place of the other kind. */
export function addStock(s: HoldingsState, o: { symbol: string; qty: number; avg: number; from?: 'paper'; note?: BuyNote }): HoldingsState {
  const symbol = o.symbol.trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol) || !Number.isInteger(o.qty) || o.qty < 1 || !finite(o.avg, 0.01, 1e7)) return s;
  const held = s.holdings.find((h): h is StockHolding => h.kind === 'stock' && h.symbol === symbol);
  const from: Pick<StockHolding, 'from' | 'note'> = { ...(o.from === 'paper' && { from: o.from }), ...(o.note && { note: o.note }) };
  if (held && held.from !== from.from) {
    const next: StockHolding = { id: held.id, kind: 'stock', symbol, qty: o.qty, avg: o.avg, ...from };
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? next : h)) };
  }
  if (held) {
    const qty = held.qty + o.qty;
    const avg = round2((held.qty * held.avg + o.qty * o.avg) / qty);
    // Now bought on more than one day, so the date given no longer holds.
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? { ...undated(held), qty, avg, ...(o.note && { note: o.note }) } : h)) };
  }
  if (s.holdings.length >= MAX_HOLDINGS) return s;
  return { ...s, holdings: [...s.holdings, { id: s.nextId, kind: 'stock', symbol, qty: o.qty, avg: o.avg, ...from }], nextId: s.nextId + 1 };
}

/** Add a fund. One already listed gets the amounts added when both entries are measured the same way
 *  (units and units, or value and value); otherwise the new entry replaces it. The two plans of a fund are two holdings. */
export function addFund(s: HoldingsState, o: { code: number; name: string; invested: number; units: number | null; value: number | null; plan?: 'regular' }): HoldingsState {
  const units = o.units != null && finite(o.units, 1e-6, 1e12) ? o.units : null;
  const value = o.value != null && finite(o.value, 0, MAX_RUPEES) ? o.value : null;
  if (!Number.isInteger(o.code) || o.code < 1 || !finite(o.invested, 0, MAX_RUPEES) || (units == null && value == null)) return s;
  const name = String(o.name).slice(0, 120), plan = o.plan === 'regular' ? o.plan : undefined;
  const held = s.holdings.find((h): h is FundHolding => h.kind === 'fund' && h.code === o.code && h.plan === plan);
  if (held) {
    const sameUnits = units != null && held.units != null;
    const sameValue = value != null && held.value != null;
    const next: FundHolding = sameUnits || sameValue
      ? { ...undated(held), name, invested: held.invested + o.invested,
          units: sameUnits ? (held.units as number) + (units as number) : null,
          value: sameValue ? (held.value as number) + (value as number) : null }
      : { ...undated(held), name, invested: o.invested, units, value };
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? next : h)) };
  }
  if (s.holdings.length >= MAX_HOLDINGS) return s;
  return { ...s, holdings: [...s.holdings, { id: s.nextId, kind: 'fund', code: o.code, name, invested: o.invested, units, value, ...(plan && { plan }) }], nextId: s.nextId + 1 };
}

const undated = <T extends Holding>(h: T): T => { const out = { ...h }; delete out.bought; return out; };

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1950-01-01' && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/** The day all of a holding was bought, or null to forget it. A day that isn't one changes nothing. */
export function setBought(s: HoldingsState, id: number, day: string | null): HoldingsState {
  if (day !== null && !isDay(day)) return s;
  return { ...s, holdings: s.holdings.map(h => (h.id !== id ? h : day === null ? undated(h) : { ...h, bought: day })) };
}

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

/** Real shares in the list that bringing in the practice portfolio would replace. */
export function replacedByPaper(s: HoldingsState, p: Portfolio): string[] {
  const practice = new Set(p.positions.map(x => x.symbol.toUpperCase()));
  return s.holdings.flatMap(h => (h.kind === 'stock' && h.from !== 'paper' && practice.has(h.symbol) ? [h.symbol] : []));
}

export const hasVirtual = (s: HoldingsState): boolean =>
  s.cashFrom === 'paper' || s.holdings.some(h => h.kind === 'stock' && h.from === 'paper');

/** The Paper Trading portfolio's shares and cash. Importing again updates the same stocks rather than
 *  adding them twice; funds and other stocks stay. */
export function importPaper(s: HoldingsState, p: Portfolio): HoldingsState {
  let out = s;
  for (const pos of p.positions) {
    const symbol = pos.symbol.toUpperCase();
    const held = out.holdings.find((h): h is StockHolding => h.kind === 'stock' && h.symbol === symbol);
    if (held) {
      // A note about real shares doesn't pass to the virtual ones that take their place.
      const note = pos.note ?? (held.from === 'paper' ? held.note : undefined);
      const next: StockHolding = { id: held.id, kind: 'stock', symbol, qty: pos.qty, avg: round2(pos.avgCost), from: 'paper', ...(note && { note }) };
      out = { ...out, holdings: out.holdings.map(h => (h.id === held.id ? next : h)) };
    } else {
      out = addStock(out, { symbol, qty: pos.qty, avg: round2(pos.avgCost), from: 'paper', note: pos.note });
    }
  }
  out = setCash(out, p.cash);
  return out.cash > 0 ? { ...out, cashFrom: 'paper' } : out;
}

export function parse(raw: string | null): HoldingsState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.version !== 1 || !Array.isArray(v.holdings)) return null;
    let s: HoldingsState = { ...emptyHoldings(), cash: finite(v.cash, 0, MAX_RUPEES) ? v.cash : 0,
      ...(v.cashFrom === 'paper' && { cashFrom: 'paper' as const }), ...(v.complete === true && { complete: true as const }) };
    const ids: number[] = [], days: (string | null)[] = [];
    for (const h of v.holdings.slice(0, MAX_HOLDINGS)) {
      const before = s.holdings.length;
      if (h?.kind === 'stock' && typeof h.symbol === 'string') s = addStock(s, { symbol: h.symbol, qty: h.qty, avg: h.avg, from: h.from, note: typeof h.note === 'object' && h.note ? h.note : undefined });
      else if (h?.kind === 'fund') {
        s = addFund(s, { code: h.code, name: typeof h.name === 'string' ? h.name : '', invested: h.invested,
          units: h.units ?? null, value: h.value ?? null, ...(h.plan === 'regular' && { plan: h.plan }) });
      }
      if (s.holdings.length > before) { ids.push(Number.isInteger(h.id) && h.id > 0 ? h.id : 0); days.push(isDay(h.bought) ? h.bought : null); }
    }
    // Keep the saved ids (the page keys rows by them); give any missing or repeated one a fresh id.
    const used = new Set<number>();
    let next = Math.max(Number.isInteger(v.nextId) ? v.nextId : 1, ...ids.map(i => i + 1));
    const holdings = s.holdings.map((h, i) => {
      const id = ids[i] && !used.has(ids[i]) ? ids[i] : next++;
      used.add(id);
      return { ...h, id, ...(days[i] && { bought: days[i] }) };
    });
    return { ...s, holdings, nextId: next };
  } catch {
    return null;
  }
}

// ── what the API says about each holding ────────────────────────────────────

/** The fields of /stocks results the check-up reads. */
export interface StockQuote { symbol: string; name: string | null; sector: string | null; sector_label: string | null; price: number | null }
/** /mf/funds/{code}: a fund with its latest NAV and group. */
export interface FundQuote extends Fund { group: string; nav: number; nav_date: string }

/** Fractions of a holding's value in shares, bonds and gold. */
export interface Split { equity: number; debt: number; gold: number }

// The goal planner names Balanced Advantage among equity kinds and Arbitrage among debt kinds
// (lib/goals.ts categories()), so they are counted the same way here. Other hybrids by SEBI's limits.
const HYBRID: Record<string, { split: Split; note: string }> = {
  'Balanced Advantage': { split: { equity: 1, debt: 0, gold: 0 }, note: 'Moves between shares and bonds by itself; counted with equity, as the goal planner does.' },
  Arbitrage: { split: { equity: 0, debt: 1, gold: 0 }, note: 'Hedged share trades that earn a bond-like return; counted with debt, as the goal planner does.' },
  'Aggressive Hybrid': { split: { equity: 0.7, debt: 0.3, gold: 0 }, note: '65–80% in shares by SEBI\'s rules: counted as 70% shares, 30% bonds.' },
  'Balanced Hybrid': { split: { equity: 0.5, debt: 0.5, gold: 0 }, note: '40–60% in shares by SEBI\'s rules: counted as half and half.' },
  'Conservative Hybrid': { split: { equity: 0.2, debt: 0.8, gold: 0 }, note: '10–25% in shares by SEBI\'s rules: counted as 20% shares.' },
  'Equity Savings': { split: { equity: 0.3, debt: 0.7, gold: 0 }, note: 'Mostly hedged; usually 20–40% in shares that move with the market: counted as 30%.' },
  'Multi Asset Allocation': { split: { equity: 0.5, debt: 0.4, gold: 0.1 }, note: 'At least three kinds of asset: counted as 50% shares, 10% gold, 40% bonds.' },
};
const HALF: Split = { equity: 0.5, debt: 0.5, gold: 0 };

/** How a fund's value is counted in the mix, and a note when that is an approximation. */
export function fundSplit(f: Pick<FundQuote, 'group' | 'category' | 'tracks'>): { split: Split; note: string | null } {
  if (f.tracks === 'Gold' || f.tracks === 'Silver') {
    return { split: { equity: 0, debt: 0, gold: 1 }, note: f.tracks === 'Silver' ? 'Silver is counted with gold, as a precious metal.' : null };
  }
  if (f.group === 'Equity') return { split: { equity: 1, debt: 0, gold: 0 }, note: null };
  if (f.group === 'Debt') return { split: { equity: 0, debt: 1, gold: 0 }, note: null };
  if (f.group === 'Index Fund') {
    if (f.category.includes('(Equity)')) return { split: { equity: 1, debt: 0, gold: 0 }, note: null };
    if (f.category.includes('(Debt)')) return { split: { equity: 0, debt: 1, gold: 0 }, note: null };
  }
  if (f.group === 'Hybrid' && HYBRID[f.category]) return HYBRID[f.category];
  if (f.category === 'FoF Overseas') return { split: { equity: 1, debt: 0, gold: 0 }, note: 'Mostly shares of foreign companies: counted with equity.' };
  return { split: HALF, note: 'Its mix of shares and bonds varies by scheme: counted as half and half. Its factsheet gives the real split.' };
}

// ── valuing it ──────────────────────────────────────────────────────────────

export interface Row {
  id: number;
  kind: 'stock' | 'fund';
  key: string;           // symbol, or the fund's AMFI code
  label: string;
  invested: number;
  value: number | null;  // null: no price or NAV, so left out of the totals
  gain: number | null;
  gainPct: number | null;
  weight: number | null; // share of everything (priced holdings plus cash), 0–1
  sector: string | null; // stocks: the API's sector label
  split: Split;
  fromNav: boolean;      // funds: valued as units × the latest NAV
  plan?: 'regular';      // funds: a regular plan, valued at its own NAV
}

const STOCK_SPLIT: Split = { equity: 1, debt: 0, gold: 0 };

export function rows(s: HoldingsState, stocks: Record<string, StockQuote | undefined>, funds: Record<number, FundQuote | undefined>): Row[] {
  const out: Row[] = s.holdings.map(h => {
    if (h.kind === 'stock') {
      const q = stocks[h.symbol];
      const invested = h.qty * h.avg;
      const value = q?.price != null && q.price > 0 ? h.qty * q.price : null;
      return row(h.id, 'stock', h.symbol, q?.name ?? h.symbol, invested, value, q?.sector_label ?? null, STOCK_SPLIT, false);
    }
    const q = funds[h.code];
    // Never the direct plan's NAV for a regular plan: it is higher, by years of commission.
    const nav = h.plan === 'regular' ? q?.regular?.nav : q?.nav;
    const fromNav = h.units != null && nav != null && nav > 0;
    const value = fromNav ? (h.units as number) * nav : h.value;
    const name = q?.name ?? h.name;
    return { ...row(h.id, 'fund', String(h.code), h.plan === 'regular' ? `${name} (Regular)` : name, h.invested, value, null, q ? fundSplit(q).split : HALF, fromNav),
             ...(h.plan && { plan: h.plan }) };
  });
  const whole = out.reduce((a, r) => a + (r.value ?? 0), 0) + s.cash;
  return out.map(r => ({ ...r, weight: r.value != null && whole > 0 ? r.value / whole : null }));
}

function row(id: number, kind: Row['kind'], key: string, label: string, invested: number, value: number | null,
             sector: string | null, split: Split, fromNav: boolean): Row {
  const gain = value == null ? null : value - invested;
  return { id, kind, key, label, invested, value, gain, gainPct: gain != null && invested > 0 ? (gain / invested) * 100 : null,
           weight: null, sector, split, fromNav };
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
  funds: number;
}

const byValue = (a: Row, b: Row) => (b.value ?? 0) - (a.value ?? 0);
const sumWeight = (rs: Row[]) => rs.reduce((a, r) => a + (r.weight ?? 0), 0);

export function concentration(rs: Row[]): Concentration {
  const priced = rs.filter(r => r.value != null && r.value > 0).sort(byValue);
  const stocks = priced.filter(r => r.kind === 'stock');
  return {
    biggest: priced[0] ?? null, top3: sumWeight(priced.slice(0, 3)),
    biggestStock: stocks[0] ?? null, top3Stocks: sumWeight(stocks.slice(0, 3)),
    stocks: rs.filter(r => r.kind === 'stock').length, funds: rs.filter(r => r.kind === 'fund').length,
  };
}

export interface SectorShare { sector: string; value: number; share: number; ofStocks: number; symbols: string[] }

/** Direct stocks grouped by sector, largest first. `share` is of everything; `ofStocks` of the stocks only. */
export function sectorShares(rs: Row[], whole: number): SectorShare[] {
  const stocks = rs.filter(r => r.kind === 'stock' && r.value != null && r.value > 0);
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

// ── funds against the planner's checks ──────────────────────────────────────

/** The planner's rule a held fund is judged by: its own kind when the planner suggests it (`name`),
 *  otherwise the planner's rule for that style of fund applied to its category. Null when no
 *  like-for-like comparison exists (sector and theme funds, indices StockSense doesn't group). */
export interface FundKind { name: string | null; query: FundQuery }

export function fundKind(f: Pick<FundQuote, 'group' | 'category' | 'tracks'>, queries: Record<string, FundQuery>): FundKind | null {
  for (const [name, q] of Object.entries(queries)) {
    if (q.category === f.category && (q.tracks ?? null) === (f.tracks ?? null)) return { name, query: q };
  }
  if (f.category === 'Sectoral/Thematic') return null;
  const style: FundQuery['style'] | null = f.tracks ? 'passive' : f.group === 'Debt' ? 'debt'
    : f.group === 'Equity' || f.group === 'Hybrid' ? 'active' : null;
  if (!style) return null;
  const minAge = Object.values(queries).find(q => q.style === style)?.minAge ?? 3;
  return { name: null, query: { category: f.category, ...(f.tracks ? { tracks: f.tracks } : {}), style, minAge } };
}

export interface FundVerdict {
  passes: boolean;
  rank: number | null;  // among the category's funds that pass, best first
  of: number;
  listed: boolean;      // one of the funds the goal planner shows for its kind
  why: string;
  /** Why it doesn't pass: too short a record to judge, or behind similar funds too often. */
  miss?: 'new' | 'behind';
}

/** Whether a held fund passes, read from `ranked`: lib/funds.ts pickFunds() over its category's funds
 *  (the held one included) with no limit. `show` and `minPeriods` are that module's SHOW and MIN_PERIODS. */
export function fundVerdict(held: Fund, kind: FundKind, ranked: FundPick[], show: number, minPeriods: number): FundVerdict {
  const q = kind.query;
  const idx = ranked.findIndex(p => p.fund.code === held.code);
  const what = q.tracks ? `funds tracking ${q.tracks}` : `${q.category} funds`;
  if (idx >= 0) {
    const listed = kind.name != null && idx < show;
    const head = `Passes: ${ordinal(idx + 1)} of the ${ranked.length} ${what} that pass`;
    const tail = listed ? ', so the goal planner lists it.' : kind.name == null ? '. The goal planner doesn\'t suggest this kind of fund, so it lists none.' : '.';
    let detail: string;
    if (q.style === 'passive') {
      detail = ranked[idx].byCost ? costDetail(held, ranked) : returnDetail(held, ranked);
    } else {
      detail = ` ${ranked[idx].reason}.`;
    }
    return { passes: true, rank: idx + 1, of: ranked.length, listed, why: head + tail + detail };
  }
  const age = held.age_years;
  let why: string, miss: FundVerdict['miss'] = 'new';
  if (age == null || age < q.minAge) {
    why = `${age == null ? 'Its age isn\'t known' : `${age.toFixed(1)} years old`}: the rule wants ${q.minAge}+ years of history, so the record covers good markets and bad.`;
  } else if (held.return_3y == null) {
    why = 'No 3-year return yet, so there is nothing to compare.';
  } else if (q.style !== 'passive' && ((held.rolling_3y_periods ?? 0) < minPeriods || held.rolling_3y_beat_pct == null)) {
    why = `Only ${held.rolling_3y_periods ?? 0} rolling 3-year periods to judge, under the ${minPeriods} the rule needs so one lucky stretch can't decide.`;
  } else if (q.style !== 'passive') {
    miss = 'behind';
    why = `Ahead of the typical ${q.category} fund in ${pct(held.rolling_3y_beat_pct)} of 3-year periods: the rule wants more than half.`;
  } else {
    why = 'It isn\'t among the funds the rule was run on.';
  }
  return { passes: false, rank: null, of: ranked.length, listed: false, miss, why: `Doesn't pass yet. ${why}` };
}

const MAINLY_COST = 'trackers of one index differ mainly in cost.';

/** Trackers ranked by 3-year return: the held one against the highest. */
function returnDetail(held: Fund, ranked: FundPick[]): string {
  const top = Math.max(...ranked.map(p => p.fund.return_3y ?? -Infinity));
  const mine = `${pct(held.return_3y, 2)} a year over 3 years`;
  return (held.return_3y ?? -Infinity) >= top
    ? ` Its ${mine} is the highest of them; ${MAINLY_COST}`
    : ` ${mine} against ${pct(top, 2)} for the highest: ${MAINLY_COST}`;
}

/** Trackers ranked by yearly cost, where the first is the cheapest and may not have the highest return. */
function costDetail(held: Fund, ranked: FundPick[]): string {
  const back = ` It returned ${pct(held.return_3y, 2)} a year over 3 years.`;
  if (held.expense_ratio == null) return ` Its yearly cost isn't known, so it comes after the ones with a known cost.${back}`;
  const low = Math.min(...ranked.map(p => p.fund.expense_ratio ?? Infinity));
  return held.expense_ratio <= low
    ? ` It costs ${pct(held.expense_ratio, 2)} a year, the lowest known cost among them; ${MAINLY_COST}${back}`
    : ` It costs ${pct(held.expense_ratio, 2)} a year against ${pct(low, 2)} for the lowest: ${MAINLY_COST}${back}`;
}

// ── what is worth a look ────────────────────────────────────────────────────

/** One company's Before-you-buy checks (lib/checklist.ts), by the holding's id. */
export interface StockResult { id: number; judged: number; failed: { question: string; reason: string }[] }
/** One fund's verdict, by the holding's id. */
export interface FundResult { id: number; miss?: FundVerdict['miss']; passes: boolean; beat: number | null }

export interface Finding {
  id: string;
  level: Level;
  title: string;    // what we found, with its figure
  reason: string;   // one line: the detail and the range
  range: string;    // where the range is and why
  usually: string;  // what people usually do about it; never an instruction to sell
  /** For the scale: shares of everything, 0-1, with the comfortable stretch. */
  scale?: { value: number; low: number; high: number; max: number };
  holding?: number; // the holding it is about
}

/** Spread says little about a list that has only begun. */
export const SPREAD_FROM = 3;
export const judgesSpread = (holdings: number, complete?: boolean) => holdings >= SPREAD_FROM || (!!complete && holdings > 0);

const whole = (v: number) => `${Math.round(v * 100)}%`;
/** A share as a whole percent, with one decimal when rounding would put it on the line it is past. */
const near = (v: number, line: number) => (whole(v) === whole(line) && Math.abs(v - line) > 1e-9 ? `${(v * 100).toFixed(1)}%` : whole(v));
const scale = (value: number, high: number, low = 0) => ({ value, low, high, max: Math.min(1, Math.max(value, high) * 1.25) });
const PART: Record<Part, string> = { equity: 'shares', debt: 'bonds and cash', gold: 'gold' };
const SPREAD_OUT = 'People usually point new money at other companies or a broad fund, so the share shrinks by itself. Selling can mean tax and charges.';

/** Every check on the list in reading order, those within their range included: one company, three
 *  companies, one sector, the mix, then each holding (most failed checks first). */
export function allChecks(o: {
  rows: Row[]; whole: number; gaps: Gap[]; complete?: boolean; stocks: StockResult[]; funds: FundResult[];
  /** Rupees a year each regular plan costs (lib/regular.ts commissions()). */
  regular?: { id: number; label: string; cost: number }[];
}): Finding[] {
  const out: Finding[] = [];
  if (judgesSpread(o.rows.length, o.complete)) {
    const c = concentration(o.rows);
    const big = c.biggestStock;
    if (big) {
      const v = big.weight ?? 0, l = level(v, LIMITS.stock);
      out.push({
        id: 'company', level: l, holding: big.id, scale: scale(v, LIMITS.stock.ok),
        title: l === 'ok' ? `Your biggest company is ${near(v, LIMITS.stock.ok)} of everything` : `One company is ${near(v, LIMITS.stock.ok)} of everything`,
        reason: `${big.label}. Under ${whole(LIMITS.stock.ok)} is usually comfortable.`,
        range: `Under ${whole(LIMITS.stock.ok)} is usually comfortable: then even if it halves, you lose less than ${whole(LIMITS.stock.ok / 2)}. Over ${whole(LIMITS.stock.high)}, one bad year in that company can set everything back.`,
        usually: SPREAD_OUT,
      });
    }
    if (c.stocks >= 3) {
      const v = c.top3Stocks;
      out.push({
        id: 'three', level: level(v, LIMITS.top3Stocks), scale: scale(v, LIMITS.top3Stocks.ok),
        title: `Your three biggest companies are ${near(v, LIMITS.top3Stocks.ok)} of everything`,
        reason: `Under ${whole(LIMITS.top3Stocks.ok)} is usually comfortable.`,
        range: `Under ${whole(LIMITS.top3Stocks.ok)} is usually comfortable. Over ${whole(LIMITS.top3Stocks.high)}, three companies decide most of the result.`,
        usually: SPREAD_OUT,
      });
    }
    // One company in a sector is the first check again, so this one waits for two.
    const sector = sectorShares(o.rows, o.whole).find(s => s.sector !== 'Not classified' && s.symbols.length > 1);
    if (sector) {
      out.push({
        id: 'sector', level: level(sector.share, LIMITS.sector), scale: scale(sector.share, LIMITS.sector.ok),
        title: `${near(sector.share, LIMITS.sector.ok)} is in one sector, ${sector.sector}`,
        reason: `${sector.symbols.join(', ')}. Under ${whole(LIMITS.sector.ok)} is usually comfortable.`,
        range: `Companies in a sector tend to fall together. Under ${whole(LIMITS.sector.ok)} is usually comfortable. This counts the shares you hold directly, not what your funds hold.`,
        usually: 'People usually point new money at companies in other sectors, or a broad fund. Selling can mean tax and charges.',
      });
    }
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
    out.push({
      id: 'regular', level: 'watch', ...(one && { holding: o.regular[0].id }),
      title: `Your regular ${one ? 'plan costs' : 'plans cost'} about ₹${Math.round(cost).toLocaleString('en-IN')} a year extra`,
      reason: `${o.regular[0].label}${one ? '' : ` and ${o.regular.length - 1} more`}. The direct plan of the same fund has no commission in it.`,
      range: 'This is what you hold, times how much less a year each regular plan has earned than the direct plan of the same fund. The difference pays whoever sold it to you, every year. It can be worth paying when they plan with you and answer when markets fall.',
      usually: 'People who get no such help usually start new SIPs in the direct plan, and leave the old units until they have looked at the tax on moving them.',
    });
  }
  const label = (id: number) => o.rows.find(r => r.id === id)?.label ?? 'This holding';
  for (const s of [...o.stocks].sort((a, b) => b.failed.length - a.failed.length)) {
    if (!s.judged) continue;
    const n = s.failed.length;
    out.push({
      id: `stock-${s.id}`, level: n ? 'watch' : 'ok', holding: s.id,
      title: n ? `${label(s.id)} misses ${n} of ${s.judged} checks` : `${label(s.id)} misses none of its ${s.judged} checks`,
      reason: n ? `${s.failed[0].question.replace(/[^?.]$/, '$&.')}${n > 1 ? ` And ${n - 1} more.` : ''} Ideally none.` : 'None is what to look for.',
      range: 'These are the seven questions StockSense asks before anyone buys a share. Ideally none are missed. A miss is a question to look into, not a verdict on the company.',
      usually: 'People usually read up on the missed check first, and hold off adding more until they understand it.',
    });
  }
  for (const f of [...o.funds].sort((a, b) => (a.beat ?? 101) - (b.beat ?? 101))) {
    if (f.miss === 'new') continue; // too new to judge: said on its row, and not a warning
    const beat = f.beat == null ? null : pct(f.beat, 0);
    const line = beat ? `Ahead in ${beat} of 3-year stretches. Over 50% is the usual line.` : 'It passes the goal planner’s rule for its kind.';
    out.push({
      id: `fund-${f.id}`, level: f.passes ? 'ok' : 'watch', holding: f.id,
      title: f.passes ? `${label(f.id)} passes the planner’s checks`
        : (f.beat ?? 0) < 50 ? `${label(f.id)} has been behind similar funds more often than not` : `${label(f.id)} has been ahead of similar funds only half of the time`,
      reason: line,
      range: 'We look at every 3-year stretch in the fund’s history and count how often it did better than the middle fund of its kind. Over half is the usual line; over 60% is a strong record.',
      usually: 'People usually compare it with similar funds before putting in more. Moving money between funds can mean tax and exit fees.',
    });
  }
  return out;
}

/** What is outside its range, most serious first; within a level, in the order of allChecks. */
export function findings(checks: Finding[]): Finding[] {
  return [...checks.filter(c => c.level === 'high'), ...checks.filter(c => c.level === 'watch')];
}

// ── small helpers ───────────────────────────────────────────────────────────

export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}

const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
