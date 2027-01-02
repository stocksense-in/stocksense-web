// What someone owns, as this browser saves it: the shape, adding to it, and reading it back. The check-up itself is in lib/checkup.ts,
// which passes all of this on; a page that only wants to know what somebody holds needs no more than this.
import type { BuyNote } from './notes';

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
/** Units of an exchange-traded fund, held in a demat account like shares and priced like them. What they count as follows from what the
 *  ETF holds (lib/etfHeld.ts). The symbol stays as it was saved, even when NSE has changed it since. */
export interface EtfHolding extends Omit<StockHolding, 'kind'> { kind: 'etf' }
export type Holding = StockHolding | FundHolding | EtfHolding;
/** Held as a whole number at an average price, in a demat account. */
export type DematHolding = StockHolding | EtfHolding;
export const isDemat = (h: Holding): h is DematHolding => h.kind !== 'fund';

/** `cashFrom` marks virtual cash the same way; `complete` is set when someone says the list is everything they own. */
export interface HoldingsState { version: 1; holdings: Holding[]; cash: number; nextId: number; cashFrom?: 'paper'; complete?: true }

/** As many as the API gives prices for at once. It was 50 until whole lists could be brought in. */
export const MAX_HOLDINGS = 100;
export const MAX_RUPEES = 1e11;
const SYMBOL_RE = /^[A-Z0-9&_-]{1,20}$/;

export function emptyHoldings(): HoldingsState {
  return { version: 1, holdings: [], cash: 0, nextId: 1 };
}

export const finite = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Add shares; a symbol already held becomes one holding with the combined quantity and average price,
 *  the way a broker's holdings page shows it. Real and virtual shares are never added together: the
 *  newer entry takes the place of the other kind. */
export const addStock = (s: HoldingsState, o: Units): HoldingsState => addUnits(s, 'stock', o);
/** Units of an ETF, by the same rules. */
export const addEtf = (s: HoldingsState, o: Units): HoldingsState => addUnits(s, 'etf', o);

interface Units { symbol: string; qty: number; avg: number; from?: 'paper'; note?: BuyNote }
function addUnits(s: HoldingsState, kind: DematHolding['kind'], o: Units): HoldingsState {
  const symbol = o.symbol.trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol) || !Number.isInteger(o.qty) || o.qty < 1 || !finite(o.avg, 0.01, 1e7)) return s;
  const held = s.holdings.find((h): h is DematHolding => h.kind === kind && h.symbol === symbol);
  const from: Pick<StockHolding, 'from' | 'note'> = { ...(o.from === 'paper' && { from: o.from }), ...(o.note && { note: o.note }) };
  if (held && held.from !== from.from) {
    const next: DematHolding = { id: held.id, kind, symbol, qty: o.qty, avg: o.avg, ...from };
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? next : h)) };
  }
  if (held) {
    const qty = held.qty + o.qty;
    const avg = round2((held.qty * held.avg + o.qty * o.avg) / qty);
    // Now bought on more than one day, so the date given no longer holds.
    return { ...s, holdings: s.holdings.map(h => (h.id === held.id ? { ...undated(held), qty, avg, ...(o.note && { note: o.note }) } : h)) };
  }
  if (s.holdings.length >= MAX_HOLDINGS) return s;
  return { ...s, holdings: [...s.holdings, { id: s.nextId, kind, symbol, qty: o.qty, avg: o.avg, ...from }], nextId: s.nextId + 1 };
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

export const undated = <T extends Holding>(h: T): T => { const out = { ...h }; delete out.bought; return out; };

export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1950-01-01' && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

const round2 = (x: number) => Math.round(x * 100) / 100;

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
      if ((h?.kind === 'stock' || h?.kind === 'etf') && typeof h.symbol === 'string') s = addUnits(s, h.kind, { symbol: h.symbol, qty: h.qty, avg: h.avg, from: h.from, note: typeof h.note === 'object' && h.note ? h.note : undefined });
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

/** The day all of a holding was bought, or null to forget it. A day that isn't one changes nothing. */
export function setBought(s: HoldingsState, id: number, day: string | null): HoldingsState {
  if (day !== null && !isDay(day)) return s;
  return { ...s, holdings: s.holdings.map(h => (h.id !== id ? h : day === null ? undated(h) : { ...h, bought: day })) };
}
