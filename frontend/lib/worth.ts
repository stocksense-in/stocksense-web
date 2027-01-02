// What each holding is worth at the latest prices, and how much of a fund counts as shares, bonds and gold. lib/checkup.ts passes this on.
import { bondsOnly } from './fundTime.ts';
import { etfSplit, industryOf, type EtfQuote } from './etfHeld.ts';
import type { Fund } from './funds';
import type { Holding, HoldingsState } from './holdings';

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
const ALL_SHARES: Split = { equity: 1, debt: 0, gold: 0 }, ALL_BONDS: Split = { equity: 0, debt: 1, gold: 0 };
/** What a fund of funds holds, by the words SEBI has its name carry. First match wins. */
const FOF: [RegExp, Split][] = [
  [/gold and silver|gold silver/i, { equity: 0, debt: 0, gold: 1 }],
  [/multi[ -]*asset/i, HYBRID['Multi Asset Allocation'].split],
  [/aggressive hybrid/i, HYBRID['Aggressive Hybrid'].split],
  [/conservative hybrid/i, HYBRID['Conservative Hybrid'].split],
  [/income plus arbitrage|bharat bond|g-?sec|\bliquid\b|\bdebt\b/i, ALL_BONDS],
  [/\bequity\b|\bnifty|\bbse\b|factor|sector|bharat 22|s&p|nyse|hang seng|msci/i, ALL_SHARES],
];
const HALF: Split = { equity: 0.5, debt: 0.5, gold: 0 };

/** How a fund's value is counted in the mix, and a note when that is an approximation. */
export function fundSplit(f: Pick<FundQuote, 'group' | 'category' | 'tracks'> & { name?: string }): { split: Split; note: string | null } {
  if (f.tracks === 'Gold' || f.tracks === 'Silver') {
    return { split: { equity: 0, debt: 0, gold: 1 }, note: f.tracks === 'Silver' ? 'Silver is counted with gold, as a precious metal.' : null };
  }
  if (f.group === 'Equity') return { split: { equity: 1, debt: 0, gold: 0 }, note: null };
  if (f.group === 'Debt') return { split: { equity: 0, debt: 1, gold: 0 }, note: null };
  if (f.group === 'Index Fund') {
    if (f.category.includes('(Equity)')) return { split: { equity: 1, debt: 0, gold: 0 }, note: null };
    if (f.category.includes('(Debt)') || bondsOnly({ ...f, name: f.name ?? '' })) return { split: { equity: 0, debt: 1, gold: 0 }, note: null };
    const parts = /\b([1-9]\d):([1-9]\d)\b/.exec(f.name ?? ''); // "Nifty LargeMidcap250 Plus 8-13 yr G-Sec 70:30": shares first
    if (parts && Number(parts[1]) + Number(parts[2]) === 100) return { split: { equity: Number(parts[1]) / 100, debt: Number(parts[2]) / 100, gold: 0 }, note: null };
  }
  if (f.category === 'FoF Domestic' && f.name) {
    const holds = FOF.find(([name]) => name.test(f.name!));
    if (holds) return { split: holds[1], note: 'Counted by the kind of funds its name says it holds.' };
  }
  if (f.group === 'Hybrid' && HYBRID[f.category]) return HYBRID[f.category];
  if (f.category === 'FoF Overseas') return { split: { equity: 1, debt: 0, gold: 0 }, note: 'Mostly shares of foreign companies: counted with equity.' };
  return { split: HALF, note: 'Its mix of shares and bonds varies by scheme: counted as half and half. Its factsheet gives the real split.' };
}

// ── valuing it ──────────────────────────────────────────────────────────────

export interface Row {
  id: number;
  kind: Holding['kind'];
  key: string;           // symbol, or the fund's AMFI code
  label: string;
  invested: number;
  value: number | null;  // null: no price or NAV, so left out of the totals
  gain: number | null;
  gainPct: number | null;
  weight: number | null; // share of everything (priced holdings plus cash), 0–1
  sector: string | null; // stocks: the API's sector label; an ETF of one industry: that one
  split: Split;
  fromNav: boolean;      // funds: valued as units × the latest NAV
  plan?: 'regular';      // funds: a regular plan, valued at its own NAV
}

const STOCK_SPLIT: Split = { equity: 1, debt: 0, gold: 0 };

/** An ETF is worth its units at the market price, which is what they would fetch, not the value of what they hold. */
export function rows(s: HoldingsState, stocks: Record<string, StockQuote | undefined>, funds: Record<number, FundQuote | undefined>, etfs: Record<string, EtfQuote | undefined> = {}): Row[] {
  const out: Row[] = s.holdings.map(h => {
    if (h.kind === 'etf') {
      const q = etfs[h.symbol];
      return row(h.id, 'etf', h.symbol, q?.name ?? h.symbol, h.qty * h.avg, q && q.price > 0 ? h.qty * q.price : null, q ? industryOf(q) : null, q ? etfSplit(q).split : HALF, false);
    }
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
