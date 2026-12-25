// Paper trading: a virtual portfolio traded at real prices. Pure functions only (no React, no
// storage, only type imports), so `node --test` runs lib/paper.test.ts on them directly.
//
// Orders fill at the latest price the site has. Charges follow a typical discount broker for
// equity delivery on NSE (zero brokerage); they are an estimate, and the rates live in CHARGES.
//
// Mutual funds sit beside the shares in `funds` and `fundTrades`, both missing until the first fund is
// bought: portfolios saved before they existed load unchanged. `positions` and `trades` hold shares only,
// so a page that knows nothing of funds lists what it always did, while cash and valuation() count both.
import type { BuyNote, SaleWhy, Stood } from './notes';

export interface Position {
  symbol: string;
  name: string | null;
  sector: string | null;
  qty: number;
  avgCost: number;      // ₹ per share, before charges
  buyCharges: number;   // ₹ of charges paid on the shares still held (part of what a sale must recover)
  stopPct: number | null;
  openedAt: string;     // ISO date of the first buy
  note?: BuyNote;       // why it was bought (lib/notes.ts); read it with readNote()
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
  priceDay?: string;    // the day (IST) whose price this was: an order at night, or before the open, fills at an earlier day's
  sharesDay?: string;   // only when the site showed old prices on purpose: the day up to which splits and bonuses were allowed for in this one
  note?: BuyNote;       // SELL only: the note the shares had, kept because the position may be gone
  why?: SaleWhy;        // SELL only: what led to it, when the person said
  stood?: Stood;        // SELL only: how each reason stood that day, so that it can be looked back on
}

/** What each share held became or received on an ex-date, from the API. */
export interface ShareAction {
  ex_date: string;
  shares: number | null;   // how many shares each one becomes: 2 after a 1:1 bonus
  dividend: number | null; // ₹ a share
  other: string | null;    // rights, a demerger, or a split or bonus whose ratio isn't known
  subject: string;
}

/** An ex-date already applied to this portfolio. */
export interface Applied {
  symbol: string;
  name: string | null;
  exDate: string;
  before: number;       // shares held going into the day
  shares: number | null; // how many each became
  added: number;        // whole shares that came (negative when shares were merged)
  part: number;         // the part of a share that was paid in cash instead
  dividend: number | null; // ₹ a share
  cash: number;         // ₹ that came: the dividend, and the part share
  bonus?: number;       // the bonus part of `shares`: 2 for 1:1, 1 for a split alone. Tax tells the two apart; not saved before Dec 2026
}

/** Units of one mutual fund. `nav` is the newest value of one unit seen, and `navDate` its day: a fund has one
 *  value a day, published that night, so it is kept here and stays true until a newer one arrives. */
export interface FundPosition {
  code: number;         // AMFI scheme code of the direct growth plan
  name: string;
  category: string | null;
  units: number;
  cost: number;         // ₹ that bought the units held, before stamp duty
  buyCharges: number;   // ₹ of stamp duty paid on them
  nav: number;
  navDate: string;      // ISO date
  openedAt: string;     // ISO date of the first buy
}

export interface FundTrade {
  id: number;           // from the same count as Trade ids
  at: string;           // ISO timestamp
  code: number;
  name: string;
  side: Side;
  units: number;
  nav: number;
  navDate: string;      // the day of the NAV used
  amount: number;       // ₹ out of cash (BUY, stamp duty included) or into it (SELL)
  charges: number;
  pnl: number | null;   // SELL only: after stamp duty
  category?: string | null; // SELL only, for its tax once none is held
}

export interface Portfolio {
  version: 1;
  startedAt: string;    // ISO timestamp
  startCash: number;
  cash: number;
  positions: Position[];
  trades: Trade[];
  nextId: number;
  funds?: FundPosition[];
  fundTrades?: FundTrade[];
  applied?: Applied[];  // splits, bonuses and dividends since the shares were bought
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

/** Stamp duty on buying mutual fund units, as a share of what buys the units. Selling pays none. */
export const FUND_STAMP = 0.00005;
export const MIN_FUND_ORDER = 100;

export interface Charges { stt: number; exchange: number; sebi: number; stamp: number; gst: number; dp: number; total: number }

const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const inr = (x: number) => '₹' + Math.ceil(x).toLocaleString('en-IN');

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

/** Writes, replaces or takes away (null) the note on a holding. */
export function setNote(p: Portfolio, symbol: string, note: BuyNote | null): Portfolio {
  return { ...p, positions: p.positions.map(x => { if (x.symbol !== symbol) return x; const out = { ...x }; delete out.note; return note ? { ...out, note } : out; }) };
}

export type Result = { ok: true; portfolio: Portfolio; trade: Trade } | { ok: false; error: string };

/** Which day's price an order used, and in which day's shares (see Trade). */
export interface Priced { priceDay?: string; sharesDay?: string }

export interface Order extends Priced {
  symbol: string;
  name?: string | null;
  sector?: string | null;
  qty: number;
  price: number;
  stopPct?: number | null;
  note?: BuyNote | null; // leaves one already there alone when missing
}

/** Both logs with the oldest entries dropped once they hold more than MAX_TRADES between them, so that
 *  what is left is every trade since some moment, shares and funds alike. */
function trimmed(trades: Trade[], fundTrades: FundTrade[]): { trades: Trade[]; fundTrades: FundTrade[] } {
  const over = trades.length + fundTrades.length - MAX_TRADES;
  if (over <= 0) return { trades, fundTrades };
  const from = [...trades, ...fundTrades].map(t => t.id).sort((a, b) => a - b)[over];
  return { trades: trades.filter(t => t.id >= from), fundTrades: fundTrades.filter(t => t.id >= from) };
}

function log(p: Portfolio, trade: Omit<Trade, 'id'>): { trades: Trade[]; nextId: number; trade: Trade; fundTrades?: FundTrade[] } {
  const t = { ...trade, id: p.nextId };
  const kept = trimmed([...p.trades, t], p.fundTrades ?? []);
  return { trades: kept.trades, nextId: p.nextId + 1, trade: t, ...(p.fundTrades && { fundTrades: kept.fundTrades }) };
}

const logged = ({ trades, nextId, fundTrades }: ReturnType<typeof log>) => ({ trades, nextId, ...(fundTrades && { fundTrades }) });

const days = ({ priceDay, sharesDay }: Priced): Priced => ({ ...(priceDay && { priceDay }), ...(sharesDay && { sharesDay }) });

export function buy(p: Portfolio, o: Order, now: Date): Result {
  const symbol = o.symbol.trim().toUpperCase();
  if (!symbol) return { ok: false, error: 'Pick a stock first.' };
  if (!Number.isInteger(o.qty) || o.qty < 1) return { ok: false, error: 'Quantity must be a whole number of shares, at least 1.' };
  if (!(o.price > 0)) return { ok: false, error: 'No price for this stock yet.' };
  if (o.stopPct != null && !(o.stopPct > 0 && o.stopPct < 100)) return { ok: false, error: 'A stop loss is a % below your cost, between 0 and 100.' };
  const value = o.qty * o.price;
  const c = charges('BUY', value);
  if (value + c.total > p.cash + 1e-9) {
    return { ok: false, error: `Not enough cash: this needs ${inr(value + c.total)} with charges, and you have ${inr(p.cash)}.` };
  }
  const held = p.positions.find(x => x.symbol === symbol);
  const position: Position = held
    ? { ...held, qty: held.qty + o.qty, avgCost: (held.avgCost * held.qty + value) / (held.qty + o.qty),
        buyCharges: held.buyCharges + c.total, stopPct: o.stopPct === undefined ? held.stopPct : o.stopPct }
    : { symbol, name: o.name ?? null, sector: o.sector ?? null, qty: o.qty, avgCost: o.price, buyCharges: c.total,
        stopPct: o.stopPct ?? null, openedAt: now.toISOString().slice(0, 10) };
  if (o.note) position.note = o.note;
  const positions = held ? p.positions.map(x => (x.symbol === symbol ? position : x)) : [...p.positions, position];
  const l = log(p, { at: now.toISOString(), symbol, side: 'BUY', qty: o.qty, price: o.price, charges: c.total, reason: 'order', pnl: null, ...days(o) });
  return { ok: true, trade: l.trade, portfolio: { ...p, cash: r2(p.cash - value - c.total), positions, ...logged(l) } };
}

export function sell(p: Portfolio, symbol: string, qty: number, price: number, now: Date,
                     reason: 'order' | 'stop' = 'order', priced: Priced = {}): Result {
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
  const l = log(p, { at: now.toISOString(), symbol: s, side: 'SELL', qty, price, charges: c.total, reason, pnl, ...days(priced), ...(held.note && { note: held.note }) });
  return { ok: true, trade: l.trade, portfolio: { ...p, cash: r2(p.cash + value - c.total), positions, ...logged(l) } };
}

// ── mutual funds ────────────────────────────────────────────────────────────

export interface FundOrder { code: number; name: string; category?: string | null; amount: number; nav: number; navDate: string }
export type FundResult = { ok: true; portfolio: Portfolio; trade: FundTrade } | { ok: false; error: string };

/** Stamp duty inside an amount: the units are bought with what is left. */
export const fundStamp = (amount: number): number => r2(amount * FUND_STAMP / (1 + FUND_STAMP));

export const fundWorth = (f: Pick<FundPosition, 'units' | 'nav'>): number => r2(f.units * f.nav);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function logFund(p: Portfolio, trade: Omit<FundTrade, 'id'>): { trade: FundTrade; rest: Pick<Portfolio, 'trades' | 'fundTrades' | 'nextId'> } {
  const t = { ...trade, id: p.nextId };
  return { trade: t, rest: { ...trimmed(p.trades, [...(p.fundTrades ?? []), t]), nextId: p.nextId + 1 } };
}

/** Put `amount` rupees into a fund at the NAV given, or at the one already held here when that is newer.
 *  Stamp duty comes out of the amount, as it does on a real purchase. */
export function buyFund(p: Portfolio, o: FundOrder, now: Date): FundResult {
  const amount = r2(o.amount);
  if (!Number.isInteger(o.code) || o.code < 1 || !o.name) return { ok: false, error: 'Pick a fund first.' };
  if (!(o.nav > 0) || !Number.isFinite(o.nav) || !ISO_DAY.test(o.navDate)) return { ok: false, error: 'No value for this fund yet.' };
  if (!(amount >= MIN_FUND_ORDER) || !Number.isFinite(amount)) return { ok: false, error: `Put in ${inr(MIN_FUND_ORDER)} or more.` };
  if (amount > p.cash + 1e-9) return { ok: false, error: `Not enough cash: this needs ${inr(amount)}, and you have ${inr(p.cash)}.` };
  const held = p.funds?.find(f => f.code === o.code);
  const { nav, navDate } = held && held.navDate > o.navDate ? held : o;
  const stamp = fundStamp(amount);
  const cost = r2(amount - stamp);
  const units = r6(cost / nav);
  const next: FundPosition = held
    ? { ...held, units: r6(held.units + units), cost: r2(held.cost + cost), buyCharges: r2(held.buyCharges + stamp), nav, navDate }
    : { code: o.code, name: o.name, category: o.category ?? null, units, cost, buyCharges: stamp, nav, navDate, openedAt: now.toISOString().slice(0, 10) };
  const funds = held ? p.funds!.map(f => (f.code === o.code ? next : f)) : [...(p.funds ?? []), next];
  const { trade, rest } = logFund(p, { at: now.toISOString(), code: o.code, name: o.name, side: 'BUY', units, nav, navDate, amount, charges: stamp, pnl: null });
  return { ok: true, trade, portfolio: { ...p, cash: r2(p.cash - amount), funds, ...rest } };
}

/** The units that `amount` rupees of a holding comes to: never more than are held. */
export const unitsFor = (f: Pick<FundPosition, 'units' | 'nav'>, amount: number): number =>
  amount >= fundWorth(f) ? f.units : r6(amount / f.nav);

/** Sell units at the holding's own NAV. Exit load and tax are left out: neither is in the data. */
export function sellFund(p: Portfolio, code: number, units: number, now: Date): FundResult {
  const held = p.funds?.find(f => f.code === code);
  if (!held) return { ok: false, error: 'You don\'t hold this fund.' };
  if (!(units > 0)) return { ok: false, error: 'Say how much to sell.' };
  if (units > held.units + 1e-6) return { ok: false, error: `You hold ${held.units.toLocaleString('en-IN', { maximumFractionDigits: 3 })} units of this fund.` };
  // Less than a paisa left behind is all of it.
  const all = (held.units - units) * held.nav < 0.01;
  const sold = all ? held.units : units;
  const amount = r2(sold * held.nav);
  const cost = all ? held.cost : r2(held.cost * sold / held.units);
  const stamp = all ? held.buyCharges : r2(held.buyCharges * sold / held.units);
  const funds = all ? p.funds!.filter(f => f.code !== code)
    : p.funds!.map(f => (f.code === code ? { ...f, units: r6(f.units - sold), cost: r2(f.cost - cost), buyCharges: r2(f.buyCharges - stamp) } : f));
  const { trade, rest } = logFund(p, {
    at: now.toISOString(), code, name: held.name, side: 'SELL', units: sold, nav: held.nav, navDate: held.navDate, amount, charges: 0, pnl: r2(amount - cost - stamp), category: held.category,
  });
  return { ok: true, trade, portfolio: { ...p, cash: r2(p.cash + amount), funds, ...rest } };
}

/** The holdings with newer NAVs filled in. The same portfolio comes back when none is newer. */
export function markFunds(p: Portfolio, navs: Record<number, { nav: number; nav_date: string } | null | undefined>): Portfolio {
  let changed = false;
  const funds = p.funds?.map(f => {
    const n = navs[f.code];
    if (!n || !(n.nav > 0) || !ISO_DAY.test(n.nav_date) || n.nav_date < f.navDate || (n.nav_date === f.navDate && n.nav === f.nav)) return f;
    changed = true;
    return { ...f, nav: n.nav, navDate: n.nav_date };
  });
  return changed ? { ...p, funds } : p;
}

/** The oldest and newest day the funds' values are from. */
export function fundsAsOf(p: Portfolio): { from: string; to: string } | null {
  const days = (p.funds ?? []).map(f => f.navDate).sort();
  return days.length ? { from: days[0], to: days[days.length - 1] } : null;
}

export type AnyOrder = ({ is: 'shares' } & Order) | ({ is: 'fund' } & FundOrder);

/** Several orders at once: all of them, or none when one can't be placed. */
export function placeAll(p: Portfolio, orders: AnyOrder[], now: Date): { ok: true; portfolio: Portfolio } | { ok: false; error: string } {
  if (!orders.length) return { ok: false, error: 'There is nothing to place.' };
  let out = p;
  for (const o of orders) {
    const r = o.is === 'fund' ? buyFund(out, o, now) : buy(out, o, now);
    if (!r.ok) return { ok: false, error: `${o.name ?? (o.is === 'fund' ? o.code : o.symbol)}: ${r.error}` };
    out = r.portfolio;
  }
  return { ok: true, portfolio: out };
}

/** Every practice order placed so far, shares and funds. */
export const tradeCount = (p: Portfolio | null): number => (p ? p.trades.length + (p.fundTrades?.length ?? 0) : 0);

// ── shares again ────────────────────────────────────────────────────────────

export function stopPrice(pos: Position): number | null {
  return pos.stopPct == null ? null : pos.avgCost * (1 - pos.stopPct / 100);
}

/** Sell every position whose price has fallen to its stop. A stop is checked against the latest
 *  price, so after a gap down the sale happens below the stop: as it can in a real market. */
export function applyStops(p: Portfolio, prices: Record<string, number | null | undefined>, now: Date, unsure: ReadonlySet<string> = new Set(),
                           priced: Record<string, Priced | undefined> = {}): { portfolio: Portfolio; hit: Trade[] } {
  let out = p;
  const hit: Trade[] = [];
  for (const pos of p.positions) {
    const price = prices[pos.symbol];
    const stop = stopPrice(pos);
    if (stop == null || price == null || !(price > 0) || price > stop || unsure.has(pos.symbol)) continue;
    const r = sell(out, pos.symbol, pos.qty, price, now, 'stop', priced[pos.symbol]);
    if (r.ok) { out = r.portfolio; hit.push(r.trade); }
  }
  return { portfolio: out, hit };
}

// ── splits, bonuses and dividends ───────────────────────────────────────────

/** The day (IST) of an API timestamp; one without a zone is in UTC. */
export function dayOf(at: string | null | undefined): string | null {
  const t = at ? Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(at) ? at : `${at}Z`) : NaN;
  return Number.isNaN(t) ? null : new Date(t + IST * 1000).toISOString().slice(0, 10);
}

/** The day whose price a trade used. Older trades didn't keep it: before 15:30 the last close was an earlier day's. */
const pricedOn = (t: Trade) => t.priceDay ?? new Date(Date.parse(t.at) + (IST - 15.5 * 3600) * 1000).toISOString().slice(0, 10);

/** Whether any of these shares were bought at a newer price than the one of `day`. It happens when a site starts to show
 *  old prices: a price from before the purchase says nothing about it, so it must not set off a safety sale. */
export const boughtAfter = (p: Portfolio, symbol: string, day: string): boolean => p.trades.some(t => t.symbol === symbol && t.side === 'BUY' && pricedOn(t) > day);

/** The same portfolio with every order at old prices moved to the day of its price, so that it can be set beside daily
 *  closes and NIFTY 50: an order today at November's price has moved with the market since November. Orders keep their
 *  sequence. Unchanged when no order used old prices. */
export function inPriceTime(p: Portfolio): Portfolio {
  if (!p.trades.some(t => t.sharesDay)) return p;
  let last = 0;
  const trades = p.trades.map(t => {
    last = Math.max(last, t.sharesDay ? Date.parse(`${pricedOn(t)}T10:00:00Z`) : Date.parse(t.at));
    return { ...t, at: new Date(last).toISOString() };
  });
  return { ...p, trades, startedAt: trades[0].at < p.startedAt ? trades[0].at : p.startedAt };
}

/** The day whose shares a trade counts in: a split or bonus after it changes them. */
const tradeDay = (t: Trade) => t.sharesDay ?? t.priceDay ?? new Date(Date.parse(t.at) + (IST - 15.5 * 3600) * 1000).toISOString().slice(0, 10);

/** How many shares each one became through a bonus, leaving out any split the same day; undefined when the words don't say. */
export function bonusPart(a: Pick<ShareAction, 'shares' | 'subject'>): number | undefined {
  if (!a.shares) return undefined;
  if (!/bonus/i.test(a.subject)) return 1;
  if (!/split|sub-?\s?division/i.test(a.subject)) return a.shares;
  const m = /bonus\D{0,20}(\d+)\s*:\s*(\d+)/i.exec(a.subject);
  return m && Number(m[2]) > 0 ? 1 + Number(m[1]) / Number(m[2]) : undefined;
}

/** Gives each holding what its ex-dates gave a real holder, once the price shown is from that day or later: a price
 *  that has halved for a bonus is only right with twice the shares. `unsure` are holdings whose price may have dropped
 *  for a reason that can't be worked out here, so nothing should be sold on it: the ex-dates didn't load (`actions` null
 *  or without the symbol), or a business was split off. */
export function applyActions(p: Portfolio, actions: Record<string, ShareAction[]> | null,
                             prices: Record<string, { price: number | null; day: string | null } | undefined>):
                             { portfolio: Portfolio; came: Applied[]; unsure: Set<string>; splitOff: { symbol: string; name: string | null; exDate: string }[] } {
  let out = p;
  const came: Applied[] = [], unsure = new Set<string>(), splitOff: { symbol: string; name: string | null; exDate: string }[] = [];
  for (const start of p.positions) {
    const s = start.symbol, known = actions?.[s], at = prices[s];
    if (!known) { unsure.add(s); continue; }
    if (!at?.day || !((at.price ?? 0) > 0)) continue;
    for (const a of [...known].sort((x, y) => x.ex_date.localeCompare(y.ex_date))) {
      if (a.ex_date > at.day || a.ex_date < start.openedAt.slice(0, 10)) continue;
      const done = out.applied?.find(x => x.symbol === s && x.exDate === a.ex_date), bonus = bonusPart(a);
      if (done) {
        if (done.shares && done.bonus === undefined && bonus !== undefined) out = { ...out, applied: out.applied!.map(x => (x === done ? { ...x, bonus } : x)) };
        continue;
      }
      const pos = out.positions.find(x => x.symbol === s)!;
      const since = out.trades.filter(t => t.symbol === s && tradeDay(t) >= a.ex_date).reduce((n, t) => n + (t.side === 'BUY' ? t.qty : -t.qty), 0);
      const before = Math.min(pos.qty, pos.qty - since);
      if (before <= 0) continue; // bought on or after the ex-date, at a price that already allows for it
      if (a.other && a.other !== 'rights') { unsure.add(s); splitOff.push({ symbol: s, name: pos.name, exDate: a.ex_date }); }
      if (!a.shares && !a.dividend) continue;
      const after = before * (a.shares ?? 1), whole = Math.floor(after + 1e-6), part = r6(Math.max(0, after - whole));
      const qty = pos.qty - before + whole;
      const cash = r2(before * (a.dividend ?? 0) + part * (at.price as number));
      const entry: Applied = { symbol: s, name: pos.name, exDate: a.ex_date, before, shares: a.shares, added: whole - before, part, dividend: a.dividend, cash, ...(bonus !== undefined && { bonus }) };
      came.push(entry);
      out = {
        ...out, cash: r2(out.cash + cash), applied: [...(out.applied ?? []), entry],
        // The same money now stands behind more shares; a part share takes its cost with it.
        positions: qty > 0 ? out.positions.map(x => (x.symbol === s ? { ...x, qty, avgCost: x.avgCost * x.qty / (qty + part) } : x))
          : out.positions.filter(x => x.symbol !== s),
      };
      if (qty <= 0) break;
    }
  }
  return { portfolio: out, came, unsure, splitOff };
}

/** ₹ of dividends received on practice shares. */
export const dividendsOf = (p: Portfolio): number => r2((p.applied ?? []).reduce((s, a) => s + a.before * (a.dividend ?? 0), 0));

export interface Valuation {
  invested: number;     // cost of shares and funds held, before charges
  market: number | null; // their value at the latest prices (null while any share's price is missing)
  funds: number;        // the funds' part of that, at each one's newest NAV
  unrealised: number | null;
  realised: number;
  total: number | null; // cash + market
  returnPct: number | null; // total against the starting cash
  charges: number;      // every charge paid so far
}

export function valuation(p: Portfolio, prices: Record<string, number | null | undefined>): Valuation {
  const held = p.funds ?? [], sold = p.fundTrades ?? [];
  const funds = held.reduce((s, f) => s + fundWorth(f), 0);
  const invested = p.positions.reduce((s, x) => s + x.qty * x.avgCost, 0) + held.reduce((s, f) => s + f.cost, 0);
  const priced = p.positions.every(x => (prices[x.symbol] ?? 0) > 0);
  const market = priced ? p.positions.reduce((s, x) => s + x.qty * (prices[x.symbol] as number), funds) : null;
  const realised = p.trades.reduce((s, t) => s + (t.pnl ?? 0), 0) + sold.reduce((s, t) => s + (t.pnl ?? 0), 0);
  const total = market == null ? null : p.cash + market;
  return {
    invested: r2(invested),
    market: market == null ? null : r2(market),
    funds: r2(funds),
    unrealised: market == null ? null : r2(market - invested),
    realised: r2(realised),
    total: total == null ? null : r2(total),
    returnPct: total == null ? null : (total / p.startCash - 1) * 100,
    charges: r2(p.trades.reduce((s, t) => s + t.charges, 0) + sold.reduce((s, t) => s + t.charges, 0)),
  };
}

/** Cash and the holdings that have a price, with the ones left out named: for when a price is missing and
 *  `valuation` can't give a total. */
export function pricedTotal(p: Portfolio, prices: Record<string, number | null | undefined>): { total: number; without: Position[] } {
  const has = (x: Position) => (prices[x.symbol] ?? 0) > 0;
  const total = p.positions.filter(has).reduce((s, x) => s + x.qty * (prices[x.symbol] as number), p.cash + (p.funds ?? []).reduce((s, f) => s + fundWorth(f), 0));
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
  value: number;        // cash + shares held × that day's close + fund units × the last NAV by then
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

export interface NavDay { date: string; nav: number }

const fundKey = (code: number) => `fund:${code}`; // never a symbol: those have no colon

/** Each fund's NAVs as daily points: the ones given, and the ones this portfolio traded at or last saw. */
function navPoints(p: Portfolio, navs: Record<number, NavDay[] | null | undefined>): Record<string, Close[]> {
  const byDay: Record<string, Map<string, number>> = {};
  const add = (code: number, date: string, nav: number) => (byDay[fundKey(code)] ??= new Map()).set(date, nav);
  for (const [code, list] of Object.entries(navs)) for (const x of list ?? []) add(Number(code), x.date, x.nav);
  for (const t of p.fundTrades ?? []) add(t.code, t.navDate, t.nav);
  for (const f of p.funds ?? []) add(f.code, f.navDate, f.nav);
  return Object.fromEntries(Object.entries(byDay).map(([k, days]) => [k,
    [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, close]) => ({ t: Date.parse(`${date}T03:45:00Z`) / 1000, close }))]));
}

/** How many of today's shares one share of this trade has become. */
const grown = (p: Portfolio, t: Trade) => (p.applied ?? []).reduce((f, a) => (a.symbol === t.symbol && a.shares && a.exDate > tradeDay(t) ? f * a.shares : f), 1);

/** The portfolio's value at each day's close since its first trade, rebuilt from the trade log and
 *  each traded stock's daily closes; with NIFTY 50 over the same days, starting from the same money.
 *  The first point is the moment of the first trade. Days on which a held stock has no close yet are
 *  left out; a day counts once it has closed (`now`). Fewer than two points: nothing to draw yet.
 *  A fund is worth its last NAV by that day, from `navs` (the API has one a week) and the trades; without
 *  `navs` it moves only when a newer NAV was seen. */
export function valueHistory(p: Portfolio, closes: Record<string, Close[] | null | undefined>,
                             nifty: Close[] | null | undefined, now: Date,
                             navs: Record<number, NavDay[] | null | undefined> = {}): DayValue[] {
  // What each trade did to the cash and to one holding, shares and funds alike.
  const trades = [
    // In today's shares, because the closes are too: 10 bought before a 1:1 bonus count as 20.
    ...p.trades.map(t => ({ id: t.id, at: t.at, key: t.symbol, qty: (t.side === 'BUY' ? t.qty : -t.qty) * grown(p, t),
      flow: t.side === 'BUY' ? -(t.qty * t.price + t.charges) : t.qty * t.price - t.charges })),
    ...(p.fundTrades ?? []).map(t => ({ id: t.id, at: t.at, key: fundKey(t.code), qty: t.side === 'BUY' ? t.units : -t.units,
      flow: t.side === 'BUY' ? -t.amount : t.amount })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id);
  if (!trades.length) return [];
  const first = Date.parse(trades[0].at), oldest = trades[0].id;
  for (const a of p.applied ?? []) {
    const at = `${a.exDate}T10:00:00.000Z`;
    if (Date.parse(at) >= first) trades.push({ id: 0, at, key: a.symbol, qty: -a.part, flow: a.cash });
  }
  trades.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id);
  const points: Record<string, Close[] | null | undefined> = { ...closes, ...navPoints(p, navs) };

  // Where the logged trades start from. The log keeps the last MAX_TRADES, so after trimming, the
  // cash and shares before the oldest kept trade are worked back from what is held now.
  let cash = p.startCash;
  const held: Record<string, number> = {};
  if (oldest !== 1) {
    cash = r2(p.cash - trades.reduce((s, t) => s + t.flow, 0));
    for (const x of p.positions) held[x.symbol] = x.qty;
    for (const f of p.funds ?? []) held[fundKey(f.code)] = f.units;
    for (const t of trades) held[t.key] = (held[t.key] ?? 0) - t.qty;
  }

  const worth = (t: number): number | null => {
    let total = cash;
    for (const [s, q] of Object.entries(held)) {
      if (q <= 1e-6) continue; // fund units leave a little rounding behind
      const c = closeAt(points[s], t);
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
  for (const pts of [nifty, ...Object.values(points)]) for (const x of pts ?? []) days.add(istDay(x.t));
  const end = now.getTime() / 1000;
  let next = 0;
  for (const day of [...days].sort((a, b) => a - b)) {
    const at = closesAt(day);
    if (at <= t0 || at > end) continue;
    for (; next < trades.length && Date.parse(trades[next].at) / 1000 <= at; next++) {
      const t = trades[next];
      cash = r2(cash + t.flow);
      held[t.key] = (held[t.key] ?? 0) + t.qty;
    }
    const value = worth(at);
    if (value == null) continue;
    const n = niftyBase == null ? null : closeAt(nifty, at);
    out.push({ t: at, value, nifty: n == null || niftyBase == null ? null : r2(start * n / niftyBase) });
  }
  return out;
}

/** With funds, the portfolio and NIFTY 50 up to the same day: a NAV comes a day or more after share prices, so
 *  today's total against today's NIFTY 50 would credit the funds with a move they haven't shown yet. The day is
 *  the oldest the funds are valued at, or NIFTY 50's last close when that is older. Null without funds, and until
 *  that day is after the start. `byDay` comes from valueHistory(). */
export function compareSameDay(p: Portfolio, nifty: Close[], byDay: DayValue[]): { day: string; mine: number; nifty: number } | null {
  const from = fundsAsOf(p)?.from;
  if (!from) return null;
  const last = Math.floor(Date.parse(`${from}T00:00:00Z`) / 86_400_000);
  const points = nifty.filter(x => istDay(x.t) <= last);
  const market = benchmarkSince(points, p.startedAt);
  if (market === null) return null;
  const day = istDay(points[points.length - 1].t);
  const at = byDay.find((d, i) => i > 0 && istDay(d.t) === day);
  return at ? { day: new Date(day * 86_400_000).toISOString().slice(0, 10), mine: (at.value / p.startCash - 1) * 100, nifty: market } : null;
}

/** One company's shares from the first buy to a sale, or to today, beside NIFTY 50 over the same days. */
export interface Spell {
  openedAt: string;     // ISO timestamp of the first buy
  from: string;         // the day whose price that buy used, which is earlier for an order on a holiday
  to: string;           // ISO day of the last price used
  buys: number;
  cost: number;         // ₹ paid for the shares still held at the end, before charges
  gainPct: number;      // the price at the end against the average paid
  /** What the same rupees, put in on the same days, did in NIFTY 50. null: it didn't load. 'soon': no later close yet. */
  marketPct: number | null | 'soon';
}

/** `end` is a sale from the log, or today's price and its day. Prices only: dividends are left out on both sides. Null
 *  when the log no longer reaches back to the first buy. */
export function spellOf(p: Portfolio, symbol: string, end: { sale: number } | { price: number; day: string }, nifty: Close[] | null): Spell | null {
  const events = [
    // An ex-date changes the shares held before it, so it comes ahead of that day's orders.
    ...(p.applied ?? []).filter(a => a.symbol === symbol).map(a => ({ day: a.exDate, id: 0, added: a.added, trade: null })),
    ...p.trades.filter(t => t.symbol === symbol).map(t => ({ day: tradeDay(t), id: t.id, added: 0, trade: t })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);
  const level = (day: string) => { let c: number | null = null; for (const x of nifty ?? []) { if (istDay(x.t) * 86_400_000 > Date.parse(`${day}T00:00:00Z`)) break; if (x.close > 0) c = x.close; } return c; };
  const until = (openedAt: string, from: string, to: string, buys: number, qty: number, cost: number, units: number | null, price: number): Spell => {
    const last = level(to), later = (nifty ?? []).some(x => { const d = new Date(istDay(x.t) * 86_400_000).toISOString().slice(0, 10); return d > from && d <= to; });
    return { openedAt, from, to, buys, cost: r2(cost), gainPct: (price * qty / cost - 1) * 100, marketPct: !nifty || units === null || last === null ? null : !later ? 'soon' : (units * last / cost - 1) * 100 };
  };
  let openedAt = '', from = '', buys = 0, qty = 0, cost = 0, units: number | null = 0;
  for (const { added, trade: t } of events) {
    if (!t) { if (qty > 0) qty += added; continue; }
    const day = pricedOn(t); // NIFTY 50 is read on the day of the price, whichever day's shares it is in
    if (t.side === 'BUY') {
      if (qty <= 0) { openedAt = t.at; from = day; buys = 0; cost = 0; units = 0; }
      const at = level(day), value = t.qty * t.price;
      buys++; qty += t.qty; cost += value;
      units = at === null || units === null ? null : units + value / at;
      continue;
    }
    if (t.qty > qty) return null;
    if ('sale' in end && end.sale === t.id) return until(openedAt, from, day < from ? from : day, buys, qty, cost, units, t.price);
    const kept = (qty - t.qty) / qty;
    qty -= t.qty; cost *= kept; units = units === null ? null : units * kept;
  }
  if ('sale' in end || qty !== p.positions.find(x => x.symbol === symbol)?.qty) return null;
  return until(openedAt, from, end.day < from ? from : end.day, buys, qty, cost, units, end.price);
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

/** The trade log as CSV (RFC 4180: CRLF lines, quoted where a cell has a comma, quote or newline). With fund
 *  trades there is one more column, for the day of the NAV used. */
export function tradesCsv(trades: Trade[], fundTrades: FundTrade[] = []): string {
  const withFunds = fundTrades.length > 0;
  const rows = [
    ...trades.map(t => ({ id: t.id, cells: [istStamp(t.at), t.side, t.symbol, t.qty, t.price, t.charges, t.pnl,
      t.reason === 'stop' ? 'Stop loss' : 'Order', ...(withFunds ? [''] : [])] as (string | number | null)[] })),
    ...fundTrades.map(t => ({ id: t.id, cells: [istStamp(t.at), t.side, t.name, t.units, t.nav, t.charges, t.pnl, 'Order', t.navDate] })),
  ].sort((a, b) => a.id - b.id).map(r => r.cells);
  const head = withFunds ? [...CSV_HEAD.map(h => (h === 'Symbol' ? 'Symbol or fund' : h === 'Qty' ? 'Shares or units' : h === 'Price (INR)' ? 'Price or NAV (INR)' : h)), 'NAV date'] : CSV_HEAD;
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export interface Mission { id: string; title: string; desc: string; done: boolean; progress: string }

export const HOLD_DAYS = 30;
export const MAX_WEIGHT = 25; // % of the portfolio in one stock

/** The habits are about owning companies. Funds count only where the words fit them: keeping something for
 *  30 days, selling something, and the portfolio that no one company should fill. */
export function missions(p: Portfolio, prices: Record<string, number | null | undefined>, now: Date): Mission[] {
  const v = valuation(p, prices);
  const sectors = new Set(p.positions.map(x => x.sector ?? x.symbol));
  const days = (iso: string) => Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000);
  const funds = p.funds ?? [];
  const longest = [...p.positions, ...funds].reduce((m, x) => Math.max(m, days(x.openedAt)), 0);
  const weights = v.total ? p.positions.map(x => (x.qty * (prices[x.symbol] ?? x.avgCost)) / (v.total as number) * 100) : [];
  const heaviest = weights.length ? Math.max(...weights) : 0;
  const allStopped = p.positions.length > 0 && p.positions.every(x => x.stopPct != null);
  const sold = [...p.trades, ...(p.fundTrades ?? [])].filter(t => t.side === 'SELL');
  return [
    { id: 'first-trade', title: 'First trade', desc: 'Buy your first shares.', done: p.trades.length > 0,
      progress: p.trades.length ? 'Done' : p.fundTrades?.length ? 'No shares bought yet' : 'No trades yet' },
    { id: 'stops', title: 'Protect every position', desc: 'Hold at least one stock, every one with a stop loss.',
      done: allStopped, progress: `${p.positions.filter(x => x.stopPct != null).length}/${p.positions.length} with a stop` },
    { id: 'diversify', title: 'Spread across sectors', desc: 'Hold stocks from 3 different sectors at once.',
      done: sectors.size >= 3, progress: `${Math.min(sectors.size, 3)}/3 sectors` },
    { id: 'sizing', title: 'No single bet', desc: `Hold 4+ stocks, none over ${MAX_WEIGHT}% of the portfolio.`,
      done: p.positions.length >= 4 && heaviest <= MAX_WEIGHT,
      progress: p.positions.length ? `largest ${heaviest.toFixed(0)}%` : funds.length ? 'No shares held' : 'No holdings' },
    { id: 'patience', title: 'Patience', desc: `Keep a position for ${HOLD_DAYS} days.`, done: longest >= HOLD_DAYS,
      progress: `${Math.min(longest, HOLD_DAYS)}/${HOLD_DAYS} days` },
    { id: 'close', title: 'Close a trade', desc: 'Sell a position and see what it made after charges.',
      done: sold.length > 0, progress: sold.length ? `${sold.length} sold` : 'Nothing sold yet' },
  ];
}

/** The habits of the new look: missions() without the one for selling, which asks for a trade, and with one for knowing
 *  why. The ones that take no further buying come first. `noted` says whether a holding's reasons, and what would
 *  change them, are written down. */
export function habits(p: Portfolio, prices: Record<string, number | null | undefined>, now: Date, noted: (x: Position) => boolean): Mission[] {
  const by = Object.fromEntries(missions(p, prices, now).map(m => [m.id, m]));
  const n = p.positions.filter(noted).length, of = p.positions.length;
  const reasons: Mission = { id: 'reasons', title: 'Know your reasons', desc: 'Write down why you own each company, and what would make you sell.', done: of > 0 && n === of, progress: `${n}/${of} written` };
  return [by['first-trade'], by.stops, reasons, by.patience, by.diversify, by.sizing];
}

const numbers = (...vs: unknown[]): boolean => vs.every(v => typeof v === 'number' && Number.isFinite(v));
const isTime = (v: unknown): boolean => typeof v === 'string' && Number.isFinite(Date.parse(v));
const words = (...vs: unknown[]): boolean => vs.every(v => v == null || typeof v === 'string'); // anything else can't be shown
// Only fields that have been saved since the first version: an old portfolio has to load.
const isPosition = (x: Position | null): boolean => !!x && typeof x.symbol === 'string' && words(x.name, x.sector) && numbers(x.qty, x.avgCost, x.buyCharges) && isTime(x.openedAt)
  && (x.stopPct == null || numbers(x.stopPct));
const isTrade = (t: Trade | null): boolean => !!t && typeof t.symbol === 'string' && numbers(t.id, t.qty, t.price, t.charges) && isTime(t.at) && (t.pnl == null || numbers(t.pnl));
const isFundTrade = (t: FundTrade | null): boolean => !!t && typeof t.name === 'string' && numbers(t.id, t.code, t.units, t.nav, t.amount, t.charges) && isTime(t.at) && (t.pnl == null || numbers(t.pnl));
const isApplied = (a: Applied | null): boolean => !!a && typeof a.symbol === 'string' && words(a.name) && isTime(a.exDate) && numbers(a.before, a.added, a.part, a.cash);
const isFund = (f: FundPosition | null): boolean => !!f && Number.isInteger(f.code) && typeof f.name === 'string' && words(f.category)
  && [f.units, f.cost, f.buyCharges, f.nav].every(v => typeof v === 'number' && Number.isFinite(v)) && ISO_DAY.test(f.navDate);

/** A stored portfolio, or null when it isn't one (so a damaged save starts fresh, not crashes). */
export function parse(raw: string | null): Portfolio | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (p?.version !== 1 || typeof p.cash !== 'number' || !Array.isArray(p.positions) || !Array.isArray(p.trades)) return null;
    if (!p.positions.every(isPosition) || !p.trades.every(isTrade) || !isTime(p.startedAt) || !numbers(p.startCash, p.nextId)) return null;
    if (p.funds !== undefined && !(Array.isArray(p.funds) && p.funds.every(isFund))) return null;
    if (p.fundTrades !== undefined && !(Array.isArray(p.fundTrades) && p.fundTrades.every(isFundTrade))) return null;
    if (p.applied !== undefined && !(Array.isArray(p.applied) && p.applied.every(isApplied))) return null;
    return p as Portfolio;
  } catch {
    return null;
  }
}
