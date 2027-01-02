// The site's own checks on what somebody owns: seven questions for a company, the goal planner's rule for a fund. useChecks.ts loads this when
// there is something to judge.
import { loadFunds } from '@/lib/fundLoader';
import { FUND_QUERIES, MIN_PERIODS, pickFunds, SHOW } from '@/lib/funds';
import { fundKind, fundVerdict, type FundKind, type FundVerdict } from '@/lib/fundVerdict';
import type { FundQuote } from '@/lib/worth';

export { checklist } from '@/lib/checklist';

/** `kind: null` when there is no like-for-like rule for the fund; `verdict: null` when the others didn't load. */
export interface FundCheck { kind: FundKind | null | undefined; verdict: FundVerdict | null; byCost?: boolean }

export async function checkFund(quote: FundQuote): Promise<FundCheck> {
  const kind = fundKind(quote, FUND_QUERIES);
  if (!kind) return { kind, verdict: null };
  const peers = await loadFunds(kind.query);
  if (!peers) return { kind, verdict: null };
  const all = [...peers.filter(f => f.code !== quote.code), quote];
  const ranked = pickFunds(all, kind.query, all.length);
  return { kind, verdict: fundVerdict(quote, kind, ranked, SHOW, MIN_PERIODS), byCost: ranked[0]?.byCost };
}
