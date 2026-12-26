// The fund someone rehearses with: a real one that passes the checks or that they choose, and what its regular plan costs.
import { api } from '@/lib/api';
import { fundSplit } from '@/lib/checkup';
import { MADE_UP, middle, type SipFund } from '@/lib/firstSip';
import { FUND_QUERIES, picksFor } from '@/lib/funds';
import { RATES } from '@/lib/goals';
import { choose } from '@/lib/invest';
import type { FundSummary } from '@/lib/mf';
import { measured, planningRate } from '@/lib/regular';

type Priced = FundSummary & { nav: number };
export const priced = (f: FundSummary): f is Priced => typeof f.nav === 'number' && f.nav > 0;

/** Funds of the same kind with their regular plans; null when they didn't load. */
const alike = (category: string, tracks: string | null | undefined, signal?: AbortSignal): Promise<FundSummary[] | null> =>
  api.mfFunds({ category, tracks: tracks ?? undefined, sort: 'return_3y', order: 'desc', limit: 200, regular: true }, signal).then(l => l?.funds ?? null);

function rehearsed(f: Priced, peers: FundSummary[]): SipFund {
  const split = fundSplit(f).split, own = measured(f.regular);
  const base = { code: f.code, name: f.name, category: f.category, nav: f.nav, navDate: f.nav_date ?? null, regularNav: f.regular?.nav ?? null, rate: planningRate(split, RATES), shares: split.equity };
  if (own) return { ...base, gap: Math.max(0, own.gap), gapYears: own.years, from: 'fund' };
  // Its own regular plan wasn't found for certain, or is too new: the middle of the similar funds stands in, and the page says so.
  const usual = middle(peers.flatMap(p => (p.regular?.gap_3y != null ? [p.regular.gap_3y] : [])));
  return usual === null ? { ...base, gap: MADE_UP.gap, gapYears: 3, from: 'example' } : { ...base, gap: Math.max(0, usual), gapYears: 3, from: 'similar' };
}

/** One particular fund. */
export async function fundByCode(code: number, signal: AbortSignal): Promise<SipFund | null> {
  const f = await api.mfFund(code, signal);
  if (!f || !priced(f)) return null;
  return rehearsed(f, measured(f.regular) ? [] : await alike(f.category, f.tracks, signal) ?? []);
}

/** The first fund of a kind that passes the site's checks and takes the amount: the one a plan for it shows first. */
export async function fundOfKind(kind: string, amount: number, signal: AbortSignal): Promise<SipFund | null> {
  const q = FUND_QUERIES[kind];
  const all = (await alike(q.category, q.tracks, signal))?.filter(priced);
  if (!all?.length) return null;
  const f = all.find(x => x.code === choose(picksFor(all, q, amount).picks, amount)?.pick.fund.code) ?? all[0];
  return rehearsed(f, all);
}

/** Stands in when no fund loads, so that the rehearsal still works. */
export const madeUp = (): SipFund => ({
  code: null, name: MADE_UP.name, category: MADE_UP.category, nav: MADE_UP.nav, navDate: null, regularNav: null, gap: MADE_UP.gap, gapYears: 3, from: 'example', rate: RATES.equity, shares: 1,
});
