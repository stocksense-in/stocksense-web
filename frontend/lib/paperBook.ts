// The practice portfolio as it is saved, and what other pages ask of it: how many orders there are, and what one costs. The rules of
// buying, selling, stops, splits and missions are in lib/paper.ts, which passes all of this on; only the pages that trade load those.
import type { BuyNote, SaleWhy, Stood } from './notes';
import { rulesOn, TEXT_DAY } from './rules.ts';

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
  etf?: EtfTag;         // only for units of an ETF
}

/** How an ETF's gain is taxed, kept with the order because the charges follow it too. `unsure` where it can't be told (lib/etfHeld.ts). */
export type EtfTag = 'equity' | 'listedDebt' | 'listed' | 'unsure';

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
  etf?: EtfTag;         // only for units of an ETF
}

/** The sales to look back on. Not those of an ETF: nobody is asked why they bought one, and looking back is about one company. */
export const toLookBackOn = (trades: Trade[]): Trade[] => trades.filter(t => t.side === 'SELL' && !t.etf);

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

/** The rates the pages quote (lib/rules.ts). Equity delivery on NSE: STT both sides; stamp duty on buys; GST on the
 *  exchange and SEBI fees; the depository charge once per stock sold on a day. */
export const CHARGES = rulesOn(TEXT_DAY);
export const MIN_FUND_ORDER = 100;

export interface Charges { stt: number; exchange: number; sebi: number; stamp: number; gst: number; dp: number; total: number }

const r2 = (x: number) => Math.round(x * 100) / 100;

/** The rate of STT on a trade in shares, or in an ETF of this kind: on those, only the sale of one of Indian shares. Where the kind can't be told,
 *  as if it were one of those: it comes to ₹1 in a lakh. */
export const sttRate = (side: Side, day: string, etf?: EtfTag): number => (!etf ? rulesOn(day).stt : side === 'SELL' && (etf === 'equity' || etf === 'unsure') ? rulesOn(day).sttEtf : 0);

/** Charges on a delivery trade of this day. `etf` only for units of one: the rest of the charges are the same as on shares. */
export function charges(side: Side, value: number, day: string, etf?: EtfTag): Charges {
  const CHARGES = rulesOn(day);
  const stt = value * sttRate(side, day, etf);
  const exchange = value * CHARGES.exchange;
  const sebi = value * CHARGES.sebi;
  const stamp = side === 'BUY' ? value * CHARGES.stamp : 0;
  const gst = (exchange + sebi) * CHARGES.gst;
  const dp = side === 'SELL' ? CHARGES.dp : 0;
  const parts = { stt: r2(stt), exchange: r2(exchange), sebi: r2(sebi), stamp: r2(stamp), gst: r2(gst), dp };
  return { ...parts, total: r2(stt + exchange + sebi + stamp + gst + dp) };
}

/** The most whole shares this cash buys at this price, charges included. */
export function affordable(cash: number, price: number, day: string, etf?: EtfTag): number {
  if (!(price > 0) || !(cash > 0)) return 0;
  let n = Math.floor(cash / price);
  while (n > 0 && n * price + charges('BUY', n * price, day, etf).total > cash + 1e-9) n--;
  return n;
}

export function newPortfolio(now: Date, cash = START_CASH): Portfolio {
  return { version: 1, startedAt: now.toISOString(), startCash: cash, cash, positions: [], trades: [], nextId: 1 };
}

/** Every practice order placed so far, shares and funds. */
export const tradeCount = (p: Portfolio | null): number => (p ? p.trades.length + (p.fundTrades?.length ?? 0) : 0);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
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
