'use client';
import { useMemo } from 'react';
import { isReal } from '@/lib/goalBook';
import { useHoldings } from '@/lib/holdingsStore';
import type { Holding } from '@/lib/holdings';
import { charges } from '@/lib/paperBook';
import { bill, billEitherWay, earlierOf, owned, type Ask, type Bill, type Saved, type What } from '@/lib/sell';
import { rulesOn } from '@/lib/rules';
import { dayInIndia } from '@/lib/tax';
import { useSlab } from '@/lib/taxStore';

/** What every step after the first gets: the sale, a way to change it, and the way on and back. */
export interface SellStep { s: Saved & { what: What }; set: (r: Partial<Saved>) => void; onNext: () => void; onBack: () => void; onAgain: () => void }

export const unit = (w: What, n = 2): string => (w.kind === 'stock' ? (n === 1 ? 'share' : 'shares') : n === 1 ? 'unit' : 'units');
export const many = (w: What, n: number): string => `${n.toLocaleString('en-IN', { maximumFractionDigits: 3 })} ${unit(w, n)}`;
/** The smallest part of it that can be sold. */
export const stepOf = (w: What): number => (w.kind === 'fund' ? 0.001 : 1);
export const qtyOf = (s: Saved): number => s.qty ?? owned(s.buys);
export const abroad = (w: What): boolean => /overseas|international|global|world/i.test(`${w.category ?? ''} ${w.name}`);

/** The holding in What I own this started from, while it is still there. */
export function useHolding(w: What): Holding | null {
  const { state } = useHoldings();
  return state?.holdings.find(h => h.id === w.held && isReal(h) && (h.kind === 'fund' ? h.code === w.code : h.symbol === w.symbol)) ?? null;
}

/** What lib/sell.ts needs to work out the bill, for any number of them. */
export function useAsk(s: SellStep['s'], load: boolean): (qty: number) => Ask {
  const [slab] = useSlab();
  return useMemo(() => {
    const w = s.what, kind = w.tax ?? 'equity';
    const etf = w.kind !== 'etf' ? undefined : kind === 'other' || kind === 'debt' ? 'unsure' as const : kind;
    const fee = (v: number, day: string) => (w.kind !== 'fund' ? charges('SELL', v, day, etf).total : kind === 'equity' ? v * rulesOn(day).sttFund : 0);
    return qty => ({ kind, buys: s.buys, qty, price: w.price, today: dayInIndia(new Date()), slab, earlier: earlierOf(s.others), charges: fee, ...(etf && { etf }), load: load && w.kind === 'fund' && s.load && s.load !== 'none' ? s.load : null });
  }, [s, slab, load]);
}

/** One bill, or two when the only purchase has no day: then the truth is one of them. */
export type Bills = { one: Bill; two: null } | { one: null; two: { short: Bill; long: Bill } } | null;
export function billsFor(a: Ask): Bills {
  const one = bill(a);
  if (one) return { one, two: null };
  const two = billEitherWay(a);
  return two && { one: null, two };
}
/** The least that would be left, whichever it is. */
export const leastKept = (b: Bills): number => (!b ? 0 : b.one ? b.one.keep : Math.min(b.two.short.keep, b.two.long.keep));
