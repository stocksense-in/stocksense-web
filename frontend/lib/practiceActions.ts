'use client';
// Each time prices arrive for a practice portfolio: first give its shares the splits, bonuses and dividends they were
// due, then check the safety sales. Both looks use this, so neither mistakes a bonus for a fall. Rules: lib/paper.ts.
import { api, type StockOut } from './api';
import { applyActions, applyStops, dayOf, type Applied, type Portfolio, type ShareAction, type Trade } from './paper';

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

export interface Settled { came: Applied[]; hit: Trade[]; splitOff: { symbol: string; name: string | null; exDate: string }[]; names: Record<string, string | null> }

/** `current` is read again after the ex-dates load, so an order placed meanwhile isn't lost. */
export async function settle(current: () => Portfolio, update: (p: Portfolio) => void, stocks: Pick<StockOut, 'symbol' | 'price' | 'price_at' | 'updated_at'>[]): Promise<Settled | null> {
  if (!current().positions.length) return null;
  const actions = await actionsFor(current());
  const saved = current();
  const { portfolio, came, unsure, splitOff } = applyActions(saved, actions, Object.fromEntries(stocks.map(s => [s.symbol, { price: s.price, day: dayOf(s.price_at ?? s.updated_at) }])));
  const names = Object.fromEntries(saved.positions.map(x => [x.symbol, x.name]));
  const { portfolio: next, hit } = applyStops(portfolio, Object.fromEntries(stocks.map(s => [s.symbol, s.price])), new Date(), unsure);
  if (next !== saved) update(next);
  return { came, hit, splitOff, names };
}
