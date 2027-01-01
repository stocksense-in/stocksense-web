// An investment profile as it is saved, and what other pages ask of it: whether the amount is the person's own. The rules that pick companies
// for it are in lib/profile.ts, which passes all of this on; only the pages that show companies for a profile load those.

export type Horizon = '3m' | '1y' | '3y' | '5y';
export type Risk = 'conservative' | 'moderate' | 'aggressive';

export interface Profile {
  version: 1;
  capital: number;
  horizon: Horizon;
  risk: Risk;
  sectors: string[]; // sector codes from /sectors; empty means any
  /** Our starting amount, when a page asked for something else and saved the profile. Counts only while `capital` is still that. */
  assumed?: number;
}

export const HORIZONS: { id: Horizon; label: string }[] = [
  { id: '3m', label: '3 months' }, { id: '1y', label: '1 year' }, { id: '3y', label: '3 years' }, { id: '5y', label: '5+ years' },
];
export const RISKS: Risk[] = ['conservative', 'moderate', 'aggressive'];
export const MAX_SECTORS = 5;
export const MIN_POSITION = 10_000; // below this the ₹16 depository charge on a sale is over 0.15%
// Banks and lenders borrow to lend, so debt to equity says nothing about their risk.
export const LENDERS = new Set(['bank', 'finance', 'nbfc']);

export function defaultProfile(): Profile {
  return { version: 1, capital: 100_000, horizon: '3y', risk: 'moderate', sectors: [] };
}

/** What the new look starts a profile from. "5+ years" is what Money to invest starts from too; for three years our own plan holds no shares at all. */
export const startProfile = (): Profile => ({ ...defaultProfile(), horizon: '5y' });

/** A profile saved from one answer about risk: the amount in it is ours until they give one. */
export const fromRisk = (risk: Risk, horizon: Horizon): Profile => ({ ...defaultProfile(), risk, horizon, assumed: defaultProfile().capital });
/** Whether the amount is theirs, so that no page tells them what to do with money they never mentioned. */
export const amountGiven = (p: Profile): boolean => p.assumed !== p.capital;
/** The profile once they have seen the amount and saved it. */
export const confirmed = ({ version, capital, horizon, risk, sectors }: Profile): Profile => ({ version, capital, horizon, risk, sectors });

export function parse(raw: string | null): Profile | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.version !== 1 || !RISKS.includes(v.risk) || !HORIZONS.some(h => h.id === v.horizon)) return null;
    if (!Number.isFinite(v.capital) || v.capital <= 0 || !Array.isArray(v.sectors)) return null;
    return { version: 1, capital: v.capital, horizon: v.horizon, risk: v.risk,
      sectors: v.sectors.filter((s: unknown) => typeof s === 'string').slice(0, MAX_SECTORS), ...(Number.isFinite(v.assumed) && { assumed: v.assumed }) };
  } catch {
    return null;
  }
}
