// Portfolio check-up: what someone already owns (stocks, mutual funds, cash), what it is worth now,
// how concentrated it is, and how its mix compares with the goal planner's. Pure functions with
// only type imports, so `npm test` runs them (lib/checkup.test.ts). The page passes in what the
// other modules decide (lib/goals.ts mix(), lib/funds.ts pickFunds()) rather than this file
// repeating their rules. Everything here describes; nothing says to buy or sell.
import type { Fund, FundQuery, Pick as FundPick } from './funds';
import type { Mix } from './goals';
import type { Portfolio } from './paper';
import type { Horizon } from './profile';

// ── what is stored ──────────────────────────────────────────────────────────

export interface StockHolding { id: number; kind: 'stock'; symbol: string; qty: number; avg: number }
/** A fund is valued from `units` × the latest NAV when units are known, else from the `value` entered. */
export interface FundHolding { id: number; kind: 'fund'; code: number; name: string; invested: number; units: number | null; value: number | null }
export type Holding = StockHolding | FundHolding;

export interface HoldingsState { version: 1; holdings: Holding[]; cash: number; nextId: number }

export const MAX_HOLDINGS = 50;
const MAX_RUPEES = 1e11;
const SYMBOL_RE = /^[A-Z0-9&_-]{1,20}$/;

export function emptyHoldings(): HoldingsState {
  return { version: 1, holdings: [], cash: 0, nextId: 1 };
}

const finite = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Add shares; a symbol already held becomes one holding with the combined quantity and average price,
 *  the way a broker's holdings page shows it. */
export function addStock(s: HoldingsState, o: { symbol: string; qty: number; avg: number }): HoldingsState {
  const symbol = o.symbol.trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol) || !Number.isInteger(o.qty) || o.qty < 1 || !finite(o.avg, 0.01, 1e7)) return s;
  const held = s.holdings.find((h): h is StockHolding => h.kind === 'stock' && h.symbol === symbol);
  if (held) {
    const qty = held.qty + o.qty;
    const avg = round2((held.qty * held.avg + o.qty * o.avg) / qty);
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? { ...held, qty, avg } : h)) };
  }
  if (s.holdings.length >= MAX_HOLDINGS) return s;
  return { ...s, holdings: [...s.holdings, { id: s.nextId, kind: 'stock', symbol, qty: o.qty, avg: o.avg }], nextId: s.nextId + 1 };
}

/** Add a fund. One already listed gets the amounts added when both entries are measured the same way
 *  (units and units, or value and value); otherwise the new entry replaces it. */
export function addFund(s: HoldingsState, o: { code: number; name: string; invested: number; units: number | null; value: number | null }): HoldingsState {
  const units = o.units != null && finite(o.units, 1e-6, 1e12) ? o.units : null;
  const value = o.value != null && finite(o.value, 0, MAX_RUPEES) ? o.value : null;
  if (!Number.isInteger(o.code) || o.code < 1 || !finite(o.invested, 0, MAX_RUPEES) || (units == null && value == null)) return s;
  const name = String(o.name).slice(0, 120);
  const held = s.holdings.find((h): h is FundHolding => h.kind === 'fund' && h.code === o.code);
  if (held) {
    const sameUnits = units != null && held.units != null;
    const sameValue = value != null && held.value != null;
    const next: FundHolding = sameUnits || sameValue
      ? { ...held, name, invested: held.invested + o.invested,
          units: sameUnits ? (held.units as number) + (units as number) : null,
          value: sameValue ? (held.value as number) + (value as number) : null }
      : { ...held, name, invested: o.invested, units, value };
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? next : h)) };
  }
  if (s.holdings.length >= MAX_HOLDINGS) return s;
  return { ...s, holdings: [...s.holdings, { id: s.nextId, kind: 'fund', code: o.code, name, invested: o.invested, units, value }], nextId: s.nextId + 1 };
}

export function removeHolding(s: HoldingsState, id: number): HoldingsState {
  return { ...s, holdings: s.holdings.filter(h => h.id !== id) };
}

export function setCash(s: HoldingsState, cash: number): HoldingsState {
  return { ...s, cash: finite(cash, 0, MAX_RUPEES) ? cash : 0 };
}

/** The Paper Trading portfolio's shares and cash. Importing again updates the same stocks rather than
 *  adding them twice; funds and other stocks stay. */
export function importPaper(s: HoldingsState, p: Portfolio): HoldingsState {
  let out = s;
  for (const pos of p.positions) {
    const symbol = pos.symbol.toUpperCase();
    const held = out.holdings.find((h): h is StockHolding => h.kind === 'stock' && h.symbol === symbol);
    if (held) {
      out = { ...out, holdings: out.holdings.map(h => (h.id === held.id ? { ...held, qty: pos.qty, avg: round2(pos.avgCost) } : h)) };
    } else {
      out = addStock(out, { symbol, qty: pos.qty, avg: round2(pos.avgCost) });
    }
  }
  return setCash(out, p.cash);
}

export function parse(raw: string | null): HoldingsState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.version !== 1 || !Array.isArray(v.holdings)) return null;
    let s: HoldingsState = { ...emptyHoldings(), cash: finite(v.cash, 0, MAX_RUPEES) ? v.cash : 0 };
    const ids: number[] = [];
    for (const h of v.holdings.slice(0, MAX_HOLDINGS)) {
      const before = s.holdings.length;
      if (h?.kind === 'stock' && typeof h.symbol === 'string') s = addStock(s, { symbol: h.symbol, qty: h.qty, avg: h.avg });
      else if (h?.kind === 'fund') {
        s = addFund(s, { code: h.code, name: typeof h.name === 'string' ? h.name : '', invested: h.invested,
          units: h.units ?? null, value: h.value ?? null });
      }
      if (s.holdings.length > before) ids.push(Number.isInteger(h.id) && h.id > 0 ? h.id : 0);
    }
    // Keep the saved ids (the page keys rows by them); give any missing or repeated one a fresh id.
    const used = new Set<number>();
    let next = Math.max(Number.isInteger(v.nextId) ? v.nextId : 1, ...ids.map(i => i + 1));
    const holdings = s.holdings.map((h, i) => {
      const id = ids[i] && !used.has(ids[i]) ? ids[i] : next++;
      used.add(id);
      return { ...h, id };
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
    const fromNav = h.units != null && q?.nav != null && q.nav > 0;
    const value = fromNav ? (h.units as number) * (q as FundQuote).nav : h.value;
    return row(h.id, 'fund', String(h.code), q?.name ?? h.name, h.invested, value, null, q ? fundSplit(q).split : HALF, fromNav);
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
      const best = ranked[0].fund.return_3y;
      detail = idx === 0
        ? ` Its ${pct(held.return_3y, 2)} a year over 3 years is the best of them; trackers of one index differ mainly in cost.`
        : ` ${pct(held.return_3y, 2)} a year over 3 years against ${pct(best, 2)} for the best: trackers of one index differ mainly in cost.`;
    } else {
      detail = ` ${ranked[idx].reason}.`;
    }
    return { passes: true, rank: idx + 1, of: ranked.length, listed, why: head + tail + detail };
  }
  const age = held.age_years;
  let why: string;
  if (age == null || age < q.minAge) {
    why = `${age == null ? 'Its age isn\'t known' : `${age.toFixed(1)} years old`}: the rule wants ${q.minAge}+ years of history, so the record covers good markets and bad.`;
  } else if (held.return_3y == null) {
    why = 'No 3-year return yet, so there is nothing to compare.';
  } else if (q.style !== 'passive' && ((held.rolling_3y_periods ?? 0) < minPeriods || held.rolling_3y_beat_pct == null)) {
    why = `Only ${held.rolling_3y_periods ?? 0} rolling 3-year periods to judge, under the ${minPeriods} the rule needs so one lucky stretch can't decide.`;
  } else {
    why = 'Doesn\'t pass the rule for its kind.';
  }
  return { passes: false, rank: null, of: ranked.length, listed: false, why: `Doesn't pass yet. ${why}` };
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
