// What other pages need of /first-sip: how to open it on a plan, and the duty on units bought. lib/firstSip.ts passes this on.

export const LEAST = 100, MOST = 1_000_000;
/** Stamp duty on units bought, SIPs included: 0.005% of what goes in. */
export const STAMP = 0.00005;

/** The part of a plan a first SIP goes into: one fund, of the largest kind in whatever most of the money goes into. */
export function mainPart<P extends { asset: string; kind: string; amount: number }>(parts: P[], known: (kind: string) => boolean): P | null {
  const funds = parts.filter(p => known(p.kind) && p.amount >= LEAST), all = (p: P) => funds.reduce((x, f) => (f.asset === p.asset ? x + f.amount : x), 0);
  return [...funds].sort((a, b) => all(b) - all(a) || b.amount - a.amount)[0] ?? null;
}
/** The address that opens the rehearsal on a plan: the other way round from `asked`. */
export const planQuery = (part: { kind: string; amount: number }, years: number): string =>
  `?amount=${Math.min(MOST, Math.round(part.amount))}&years=${Math.min(40, Math.max(1, Math.round(years)))}&kind=${encodeURIComponent(part.kind)}`;
