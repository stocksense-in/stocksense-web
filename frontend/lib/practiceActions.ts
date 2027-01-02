'use client';
// Each time prices arrive for a practice portfolio: first give its shares the splits, bonuses and dividends they were
// due, then check the safety sales. Both looks use this, so neither mistakes a bonus for a fall. Rules: lib/paper.ts.
import { api, type StockOut } from './api';
import { applyActions, applyStops, boughtAfter, dayOf, type Applied, type Portfolio, type Priced, type ShareAction, type Trade } from './paper';
import { currentLate } from './pricesAsOfStore';

const FRESH_MS = 30 * 60_000;
let kept: { key: string; at: number; actions: Record<string, ShareAction[]> } | null = null;

/** Ex-dates of what is held since it was bought; null when they don't load. Asked for again every half hour. */
async function actionsFor(p: Portfolio): Promise<Record<string, ShareAction[]> | null> {
  const symbols = p.positions.map(x => x.symbol).sort();
  const since = p.positions.map(x => x.openedAt.slice(0, 10)).sort()[0];
  const key = `${since} ${symbols.join(',')}`;
  if (kept?.key === key && Date.now() - kept.at < FRESH_MS) return kept.actions;
  const got = await api.shareActions(symbols, since);
  if (!got) return null;
  kept = { key, at: Date.now(), actions: got.symbols };
  return got.symbols;
}

type Quote = Pick<StockOut, 'symbol' | 'price' | 'price_at' | 'updated_at' | 'etf'>;

/** For an ETF only the day its units were split is known, not into how many: said, and nothing is sold on the fall in price. */
function withEtfs(actions: Record<string, ShareAction[]> | null, stocks: Quote[]): Record<string, ShareAction[]> | null {
  if (!actions) return null;
  const split = stocks.flatMap(({ symbol, etf }): [string, ShareAction[]][] => (etf?.split && !actions[symbol]?.some(a => a.shares) ? [[symbol, [...(actions[symbol] ?? []), { ex_date: etf.split, shares: null, dividend: null, other: 'split', subject: 'Split of units' }]]] : []));
  return split.length ? { ...actions, ...Object.fromEntries(split) } : actions;
}

/** Which day an order at this price fills at. With old prices on the site, also up to when they allow for splits. */
export function pricedBy(s: Pick<Quote, 'price_at' | 'updated_at'> | null | undefined): Priced {
  return { priceDay: dayOf(s?.price_at ?? s?.updated_at) ?? undefined, sharesDay: currentLate()?.shares ?? undefined };
}
/** The same for a sale, which keeps it only when it differs from the day of the order: old prices on the site. */
export const soldBy = (s: Parameters<typeof pricedBy>[0]): Priced => (currentLate() ? pricedBy(s) : {});

export interface Settled { came: Applied[]; hit: Trade[]; splitOff: { symbol: string; name: string | null; exDate: string }[]; names: Record<string, string | null> }

/** `current` is read again after the ex-dates load, so an order placed meanwhile isn't lost. */
export async function settle(current: () => Portfolio, update: (p: Portfolio) => void, stocks: Quote[]): Promise<Settled | null> {
  if (!current().positions.length) return null;
  const actions = withEtfs(await actionsFor(current()), stocks);
  const saved = current();
  // Old prices on the site already allow for the splits and bonuses since, so those are due now, not when the prices get there.
  const late = currentLate(), dayFor = (s: Quote) => dayOf(s.price_at ?? s.updated_at);
  const { portfolio, came, unsure, splitOff } = applyActions(saved, actions, Object.fromEntries(stocks.map(s => [s.symbol, { price: s.price, day: late ? late.shares : dayFor(s) }])));
  if (late) for (const s of stocks) if (boughtAfter(portfolio, s.symbol, dayFor(s) ?? '')) unsure.add(s.symbol);
  const names = Object.fromEntries(saved.positions.map(x => [x.symbol, x.name]));
  const { portfolio: next, hit } = applyStops(portfolio, Object.fromEntries(stocks.map(s => [s.symbol, s.price])), new Date(), unsure, late ? Object.fromEntries(stocks.map(s => [s.symbol, pricedBy(s)])) : {});
  if (next !== saved) update(next);
  return { came, hit, splitOff, names };
}
