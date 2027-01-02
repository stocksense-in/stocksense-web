'use client';
import { useEffect, useState } from 'react';
import { type FundQuery, rule } from '@/lib/funds';
import type { FundSummary, Kind, Sort } from '@/lib/mf';

/** undefined while loading, null when it couldn't be loaded. */
export type Loaded<T> = T | null | undefined;

/** The four kinds by what people need them for. */
export const KIND_NAMES: Record<Kind, { need: string; what: string; title: string }> = {
  equity: { need: 'Growth over 5+ years', what: 'Shares of companies', title: 'Funds that hold shares' },
  debt: { need: 'Steadier, for up to 3 years', what: 'Bonds and deposits', title: 'Funds that hold bonds and deposits' },
  hybrid: { need: 'A mix of both', what: 'Shares, bonds and sometimes gold in one fund', title: 'Funds that mix shares and bonds' },
  other: { need: 'Gold, overseas and others', what: 'Funds that hold other funds, and ones for retirement or children', title: 'Gold, overseas and other funds' },
};

export const SORT_NAMES: Record<Sort, string> = {
  rolling_3y_beat_pct: 'Beat similar funds', return_3y: '3-year return', return_5y: '5-year return', return_1y: '1-year return',
  max_drawdown: 'Worst fall', volatility: 'Ups and downs', age_years: 'Age', name: 'Name',
};
/** One-year returns mislead, so they are offered only when a link already asks for them. */
export const SORT_CHOICES: Sort[] = ['rolling_3y_beat_pct', 'return_3y', 'return_5y', 'max_drawdown', 'volatility', 'age_years', 'name'];

/** Signs as real minus signs, for figures read next to words; a fall that rounds to nothing has no sign. */
export const minus = (s: string) => s.replace(/^-(?=0(\.0+)?%)/, '').replace(/-(?=[\d.])/g, '−');

/** What to say when a figure is missing: too short a history, or simply not in the data. */
export function missing(f: Pick<FundSummary, 'age_years'>, needsYears: number): string {
  return f.age_years != null && f.age_years < needsYears ? 'Too new' : 'Not reported';
}

/** True once something has been loading for five seconds. */
export function useSlow(loading: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setSlow(true), 5000);
    return () => { clearTimeout(t); setSlow(false); };
  }, [loading]);
  return loading && slow;
}

/** The planner's rule in words. lib/funds.ts, which the classic pages share, says "the best return"; here it is the highest. */
export const ruleWords = (q: FundQuery, byCost?: boolean) => rule(q, byCost).replace('the best ', 'the highest ');
