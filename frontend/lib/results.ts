// What a year's figures can hide: which year it is, whether one quarter made it, and a loss larger than the sales.
// Pure, with only type imports, tested in lib/results.test.ts.
import type { FinancialQuarter, Financials, FinancialYear } from './api';

type Year = Pick<FinancialYear, 'fiscal_year' | 'net_profit'>;
type Quarter = Pick<FinancialQuarter, 'period_end' | 'net_profit'>;

/** The financial year a quarter is in: 2026 for the three months to June 2025. */
export const fiscalOf = (iso: string) => Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) > 3 ? 1 : 0);

/** The last full financial year there should be results for, going by the newest quarter filed; null without quarters. */
export function newestFullYear(quarters: Quarter[]): number | null {
  const last = quarters.reduce((a, q) => (q.period_end > a ? q.period_end : a), '');
  return last ? fiscalOf(last) - (last.slice(5, 7) === '03' ? 0 : 1) : null;
}

/** 1 for each year between two, so 2018, 2024 and 2025 aren't "the last three years". */
export const inARow = (years: Year[]): boolean => years.every((y, i) => !i || y.fiscal_year === years[i - 1].fiscal_year + 1);

export interface OneQuarter { period_end: string; amount: number; /** Without it the year would have been a loss. */ carried: boolean }

/**
 * The one quarter that made most of a year's profit: a sale of land, a debt forgiven, a business given to shareholders. Null for a year
 * like any other, and for a company that earns most of its year in the same months every time (schoolbooks, ice cream).
 */
export function oneQuarter(fin: Pick<Financials, 'years' | 'quarters'> | null, fy: number): OneQuarter | null {
  const year = fin?.years.find(y => y.fiscal_year === fy);
  const own = (fin?.quarters ?? []).filter(q => q.net_profit !== null && fiscalOf(q.period_end) === fy);
  if (!year?.net_profit || year.net_profit <= 0 || own.length !== 4) return null;
  const [big, next] = [...own].sort((a, b) => b.net_profit! - a.net_profit!);
  const carried = year.net_profit < big.net_profit!;
  if (!carried && (big.net_profit! < 0.5 * year.net_profit || big.net_profit! < 3 * Math.max(next.net_profit!, 0))) return null;
  const before = fin!.quarters.find(q => q.period_end === `${Number(big.period_end.slice(0, 4)) - 1}${big.period_end.slice(4)}`);
  if (before?.net_profit && before.net_profit >= 0.5 * big.net_profit!) return null;
  return { period_end: big.period_end, amount: big.net_profit!, carried };
}

/** A net margin as a page shows it. Below −100% the number says how small the sales are, not how the business does (Neclife: −2,55,107.7%). */
export const marginShown = (v: number, format: (v: number) => string): string => (v < -100 ? 'Lost more than it sold' : format(v));
