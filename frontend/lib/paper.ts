// Paper trading: a virtual portfolio traded at real prices. Pure functions only (no React, no
// storage, no imports), so `node --test` runs lib/paper.test.ts on them directly.
//
// Orders fill at the latest price the site has. Charges follow a typical discount broker for
// equity delivery on NSE (zero brokerage); they are an estimate, and the rates live in CHARGES.

export interface Position {
  symbol: string;
  name: string | null;
  sector: string | null;
  qty: number;
  avgCost: number;      // ₹ per share, before charges
  buyCharges: number;   // ₹ of charges paid on the shares still held (part of what a sale must recover)
  stopPct: number | null;
  openedAt: string;     // ISO date of the first buy
}

export type Side = 'BUY' | 'SELL';

export interface Trade {
  id: number;
  at: string;           // ISO timestamp
  symbol: string;
  side: Side;
  qty: number;
  price: number;
  charges: number;
  reason: 'order' | 'stop';
  pnl: number | null;   // SELL only: what the sale made after all charges on those shares
}

export interface Portfolio {
  version: 1;
  startedAt: string;    // ISO timestamp
  startCash: number;
  cash: number;
  positions: Position[];
  trades: Trade[];
  nextId: number;
}

export const START_CASH = 100_000;
export const MAX_TRADES = 500;

/** Three large companies from different sectors for a first practice order. Examples to learn on: a fixed
 *  list, never chosen by how their shares have done. */
export const STARTERS = [
  { symbol: 'INFY', name: 'Infosys', sector: 'IT Services' },
  { symbol: 'ITC', name: 'ITC', sector: 'FMCG' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', sector: 'Banking' },
];

/** What a new order is filled in with: whole shares for about this much. */
export const FIRST_ORDER = 10_000;
export const DEFAULT_STOP = 8;

// Rates as of 2026, equity delivery on NSE. STT both sides; stamp duty on buys; GST on the
// exchange and SEBI fees; the depository charge once per stock sold on a day.
export const CHARGES = {
  stt: 0.001,
  exchange: 0.0000297,
  sebi: 0.000001,
  stamp: 0.00015,
  gst: 0.18,
  dp: 15.93,
};

export interface Charges { stt: number; exchange: number; sebi: number; stamp: number; gst: number; dp: number; total: number }

const r2 = (x: number) => Math.round(x * 100) / 100;

export function charges(side: Side, value: number): Charges {
  const stt = value * CHARGES.stt;
  const exchange = value * CHARGES.exchange;
  const sebi = value * CHARGES.sebi;
  const stamp = side === 'BUY' ? value * CHARGES.stamp : 0;
  const gst = (exchange + sebi) * CHARGES.gst;
  const dp = side === 'SELL' ? CHARGES.dp : 0;
  const parts = { stt: r2(stt), exchange: r2(exchange), sebi: r2(sebi), stamp: r2(stamp), gst: r2(gst), dp };
  return { ...parts, total: r2(stt + exchange + sebi + stamp + gst + dp) };
}

/** The most whole shares this cash buys at this price, charges included. */
export function affordable(cash: number, price: number): number {
  if (!(price > 0) || !(cash > 0)) return 0;
  let n = Math.floor(cash / price);
  while (n > 0 && n * price + charges('BUY', n * price).total > cash + 1e-9) n--;
  return n;
}

export function newPortfolio(now: Date, cash = START_CASH): Portfolio {
  return { version: 1, startedAt: now.toISOString(), startCash: cash, cash, positions: [], trades: [], nextId: 1 };
}

export type Result = { ok: true; portfolio: Portfolio; trade: Trade } | { ok: false; error: string };

export interface Order {
  symbol: string;
  name?: string | null;
  sector?: string | null;
  qty: number;
  price: number;
  stopPct?: number | null;
}

function log(p: Portfolio, trade: Omit<Trade, 'id'>): { trades: Trade[]; nextId: number; trade: Trade } {
  const t = { ...trade, id: p.nextId };
  return { trades: [...p.trades, t].slice(-MAX_TRADES), nextId: p.nextId + 1, trade: t };
}

export function buy(p: Portfolio, o: Order, now: Date): Result {
  const symbol = o.symbol.trim().toUpperCase();
  if (!symbol) return { ok: false, error: 'Pick a stock first.' };
  if (!Number.isInteger(o.qty) || o.qty < 1) return { ok: false, error: 'Quantity must be a whole number of shares, at least 1.' };
  if (!(o.price > 0)) return { ok: false, error: 'No price for this stock yet.' };
  if (o.stopPct != null && !(o.stopPct > 0 && o.stopPct < 100)) return { ok: false, error: 'A stop loss is a % below your cost, between 0 and 100.' };
  const value = o.qty * o.price;
  const c = charges('BUY', value);
  if (value + c.total > p.cash + 1e-9) {
    const rupees = (x: number) => '₹' + Math.ceil(x).toLocaleString('en-IN');
    return { ok: false, error: `Not enough cash: this needs ${rupees(value + c.total)} with charges, and you have ${rupees(p.cash)}.` };
  }
  const held = p.positions.find(x => x.symbol === symbol);
  const position: Position = held
    ? { ...held, qty: held.qty + o.qty, avgCost: (held.avgCost * held.qty + value) / (held.qty + o.qty),
        buyCharges: held.buyCharges + c.total, stopPct: o.stopPct === undefined ? held.stopPct : o.stopPct }
    : { symbol, name: o.name ?? null, sector: o.sector ?? null, qty: o.qty, avgCost: o.price, buyCharges: c.total,
        stopPct: o.stopPct ?? null, openedAt: now.toISOString().slice(0, 10) };
  const positions = held ? p.positions.map(x => (x.symbol === symbol ? position : x)) : [...p.positions, position];
  const l = log(p, { at: now.toISOString(), symbol, side: 'BUY', qty: o.qty, price: o.price, charges: c.total, reason: 'order', pnl: null });
  return { ok: true, trade: l.trade, portfolio: { ...p, cash: r2(p.cash - value - c.total), positions, trades: l.trades, nextId: l.nextId } };
}

export function sell(p: Portfolio, symbol: string, qty: number, price: number, now: Date,
                     reason: 'order' | 'stop' = 'order'): Result {
  const s = symbol.trim().toUpperCase();
  const held = p.positions.find(x => x.symbol === s);
  if (!held) return { ok: false, error: `You don't hold ${s}.` };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, error: 'Quantity must be a whole number of shares, at least 1.' };
  if (qty > held.qty) return { ok: false, error: `You hold ${held.qty} shares of ${s}.` };
  if (!(price > 0)) return { ok: false, error: 'No price for this stock yet.' };
  const value = qty * price;
  const c = charges('SELL', value);
  const buyShare = held.buyCharges * qty / held.qty;
  const pnl = r2(value - held.avgCost * qty - c.total - buyShare);
  const rest = held.qty - qty;
  const positions = rest === 0
    ? p.positions.filter(x => x.symbol !== s)
    : p.positions.map(x => (x.symbol === s ? { ...x, qty: rest, buyCharges: x.buyCharges - buyShare } : x));
  const l = log(p, { at: now.toISOString(), symbol: s, side: 'SELL', qty, price, charges: c.total, reason, pnl });
  return { ok: true, trade: l.trade, portfolio: { ...p, cash: r2(p.cash + value - c.total), positions, trades: l.trades, nextId: l.nextId } };
}

export function stopPrice(pos: Position): number | null {
  return pos.stopPct == null ? null : pos.avgCost * (1 - pos.stopPct / 100);
}

/** Sell every position whose price has fallen to its stop. A stop is checked against the latest
 *  price, so after a gap down the sale happens below the stop: as it can in a real market. */
export function applyStops(p: Portfolio, prices: Record<string, number | null | undefined>, now: Date): { portfolio: Portfolio; hit: Trade[] } {
  let out = p;
  const hit: Trade[] = [];
  for (const pos of p.positions) {
    const price = prices[pos.symbol];
    const stop = stopPrice(pos);
    if (stop == null || price == null || !(price > 0) || price > stop) continue;
    const r = sell(out, pos.symbol, pos.qty, price, now, 'stop');
    if (r.ok) { out = r.portfolio; hit.push(r.trade); }
  }
  return { portfolio: out, hit };
}

export interface Valuation {
  invested: number;     // cost of shares held, before charges
  market: number | null; // their value at the latest prices (null while any price is missing)
  unrealised: number | null;
  realised: number;
  total: number | null; // cash + market
  returnPct: number | null; // total against the starting cash
  charges: number;      // every charge paid so far
}

export function valuation(p: Portfolio, prices: Record<string, number | null | undefined>): Valuation {
  const invested = p.positions.reduce((s, x) => s + x.qty * x.avgCost, 0);
  const priced = p.positions.every(x => (prices[x.symbol] ?? 0) > 0);
  const market = priced ? p.positions.reduce((s, x) => s + x.qty * (prices[x.symbol] as number), 0) : null;
  const realised = p.trades.reduce((s, t) => s + (t.pnl ?? 0), 0);
  const total = market == null ? null : p.cash + market;
  return {
    invested: r2(invested),
    market: market == null ? null : r2(market),
    unrealised: market == null ? null : r2(market - invested),
    realised: r2(realised),
    total: total == null ? null : r2(total),
    returnPct: total == null ? null : (total / p.startCash - 1) * 100,
    charges: r2(p.trades.reduce((s, t) => s + t.charges, 0)),
  };
}

/** Cash and the holdings that have a price, with the ones left out named: for when a price is missing and
 *  `valuation` can't give a total. */
export function pricedTotal(p: Portfolio, prices: Record<string, number | null | undefined>): { total: number; without: Position[] } {
  const has = (x: Position) => (prices[x.symbol] ?? 0) > 0;
  const total = p.positions.filter(has).reduce((s, x) => s + x.qty * (prices[x.symbol] as number), p.cash);
  return { total: r2(total), without: p.positions.filter(x => !has(x)) };
}

/** How much price history to ask the API for so that it reaches back before the first trade. */
export function historyRange(startedAt: string, now: Date): '1mo' | '6mo' | '1y' | '5y' {
  const days = (now.getTime() - Date.parse(startedAt)) / 86_400_000;
  return days < 25 ? '1mo' : days < 170 ? '6mo' : days < 350 ? '1y' : '5y';
}

export interface Close { t: number; close: number } // one daily bar from the API: unix seconds, close

// A daily bar is stamped with the session's date (the API uses the 09:15 IST open); its close is
// known from 15:30 IST that day. Times here are unix seconds.
const IST = 5.5 * 3600;
const istDay = (t: number) => Math.floor((t + IST) / 86_400);
const closesAt = (day: number) => day * 86_400 - IST + 15.5 * 3600;
const closeTime = (t: number) => closesAt(istDay(t));

/** NIFTY 50's change since the portfolio started, from daily closes: from the last close before
 *  the start to the latest. Null when the history doesn't reach back, or no session has closed
 *  since the start. */
export function benchmarkSince(points: Close[], startedAt: string): number | null {
  if (points.length < 2) return null;
  const start = Date.parse(startedAt) / 1000;
  const before = points.filter(x => closeTime(x.t) <= start);
  const base = before.length ? before[before.length - 1] : null;
  if (!base || closeTime(points[points.length - 1].t) <= start) return null;
  return (points[points.length - 1].close / base.close - 1) * 100;
}

export interface DayValue {
  t: number;            // unix seconds: the first trade, then each day's close
  value: number;        // cash + shares held × that day's close
  nifty: number | null; // the same starting money put in NIFTY 50 instead
}

/** The last close known at time `t` (carried over days a stock didn't trade). */
function closeAt(points: Close[] | null | undefined, t: number): number | null {
  let found: number | null = null;
  for (const x of points ?? []) {
    if (closeTime(x.t) > t) break;
    if (x.close > 0) found = x.close;
  }
  return found;
}

/** The portfolio's value at each day's close since its first trade, rebuilt from the trade log and
 *  each traded stock's daily closes; with NIFTY 50 over the same days, starting from the same money.
 *  The first point is the moment of the first trade. Days on which a held stock has no close yet are
 *  left out; a day counts once it has closed (`now`). Fewer than two points: nothing to draw yet. */
export function valueHistory(p: Portfolio, closes: Record<string, Close[] | null | undefined>,
                             nifty: Close[] | null | undefined, now: Date): DayValue[] {
  const trades = [...p.trades].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id);
  if (!trades.length) return [];
  const flow = (t: Trade) => (t.side === 'BUY' ? -(t.qty * t.price + t.charges) : t.qty * t.price - t.charges);
  const signedQty = (t: Trade) => (t.side === 'BUY' ? t.qty : -t.qty);

  // Where the logged trades start from. The log keeps the last MAX_TRADES, so after trimming, the
  // cash and shares before the oldest kept trade are worked back from what is held now.
  let cash = p.startCash;
  const held: Record<string, number> = {};
  if (trades[0].id !== 1) {
    cash = r2(p.cash - trades.reduce((s, t) => s + flow(t), 0));
    for (const x of p.positions) held[x.symbol] = x.qty;
    for (const t of trades) held[t.symbol] = (held[t.symbol] ?? 0) - signedQty(t);
  }

  const worth = (t: number): number | null => {
    let total = cash;
    for (const [s, q] of Object.entries(held)) {
      if (q <= 0) continue;
      const c = closeAt(closes[s], t);
      if (c == null) return null;
      total += q * c;
    }
    return r2(total);
  };

  const t0 = Date.parse(trades[0].at) / 1000;
  const start = worth(t0);
  if (start == null) return [];
  const niftyBase = closeAt(nifty, t0);
  const out: DayValue[] = [{ t: t0, value: start, nifty: niftyBase == null ? null : start }];

  const days = new Set<number>();
  for (const pts of [nifty, ...Object.values(closes)]) for (const x of pts ?? []) days.add(istDay(x.t));
  const end = now.getTime() / 1000;
  let next = 0;
  for (const day of [...days].sort((a, b) => a - b)) {
    const at = closesAt(day);
    if (at <= t0 || at > end) continue;
    for (; next < trades.length && Date.parse(trades[next].at) / 1000 <= at; next++) {
      const t = trades[next];
      cash = r2(cash + flow(t));
      held[t.symbol] = (held[t.symbol] ?? 0) + signedQty(t);
    }
    const value = worth(at);
    if (value == null) continue;
    const n = niftyBase == null ? null : closeAt(nifty, at);
    out.push({ t: at, value, nifty: n == null || niftyBase == null ? null : r2(start * n / niftyBase) });
  }
  return out;
}

const CSV_HEAD = ['Date (IST)', 'Side', 'Symbol', 'Qty', 'Price (INR)', 'Charges (INR)', 'Profit after charges (INR)', 'Reason'];

function csvCell(v: string | number | null): string {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** "2026-12-01 10:30" in Indian time, whatever the browser's time zone. */
function istStamp(iso: string): string {
  return new Date(Date.parse(iso) + IST * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

/** The trade log as CSV (RFC 4180: CRLF lines, quoted where a cell has a comma, quote or newline). */
export function tradesCsv(trades: Trade[]): string {
  const rows = trades.map(t => [istStamp(t.at), t.side, t.symbol, t.qty, t.price, t.charges, t.pnl,
                                t.reason === 'stop' ? 'Stop loss' : 'Order']);
  return [CSV_HEAD, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export interface Mission { id: string; title: string; desc: string; done: boolean; progress: string }

export const HOLD_DAYS = 30;
export const MAX_WEIGHT = 25; // % of the portfolio in one stock

export function missions(p: Portfolio, prices: Record<string, number | null | undefined>, now: Date): Mission[] {
  const v = valuation(p, prices);
  const sectors = new Set(p.positions.map(x => x.sector ?? x.symbol));
  const days = (iso: string) => Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000);
  const longest = p.positions.reduce((m, x) => Math.max(m, days(x.openedAt)), 0);
  const weights = v.total ? p.positions.map(x => (x.qty * (prices[x.symbol] ?? x.avgCost)) / (v.total as number) * 100) : [];
  const heaviest = weights.length ? Math.max(...weights) : 0;
  const allStopped = p.positions.length > 0 && p.positions.every(x => x.stopPct != null);
  const sold = p.trades.filter(t => t.side === 'SELL');
  return [
    { id: 'first-trade', title: 'First trade', desc: 'Buy your first shares.', done: p.trades.length > 0,
      progress: p.trades.length ? 'Done' : 'No trades yet' },
    { id: 'stops', title: 'Protect every position', desc: 'Hold at least one stock, every one with a stop loss.',
      done: allStopped, progress: `${p.positions.filter(x => x.stopPct != null).length}/${p.positions.length} with a stop` },
    { id: 'diversify', title: 'Spread across sectors', desc: 'Hold stocks from 3 different sectors at once.',
      done: sectors.size >= 3, progress: `${Math.min(sectors.size, 3)}/3 sectors` },
    { id: 'sizing', title: 'No single bet', desc: `Hold 4+ stocks, none over ${MAX_WEIGHT}% of the portfolio.`,
      done: p.positions.length >= 4 && heaviest <= MAX_WEIGHT,
      progress: p.positions.length ? `largest ${heaviest.toFixed(0)}%` : 'No holdings' },
    { id: 'patience', title: 'Patience', desc: `Keep a position for ${HOLD_DAYS} days.`, done: longest >= HOLD_DAYS,
      progress: `${Math.min(longest, HOLD_DAYS)}/${HOLD_DAYS} days` },
    { id: 'close', title: 'Close a trade', desc: 'Sell a position and see what it made after charges.',
      done: sold.length > 0, progress: sold.length ? `${sold.length} sold` : 'Nothing sold yet' },
  ];
}

/** A stored portfolio, or null when it isn't one (so a damaged save starts fresh, not crashes). */
export function parse(raw: string | null): Portfolio | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (p?.version !== 1 || typeof p.cash !== 'number' || !Array.isArray(p.positions) || !Array.isArray(p.trades)) return null;
    return p as Portfolio;
  } catch {
    return null;
  }
}
