// A goal's days, what is put aside for it and which holdings are its own. Every page that adds up someone's money needs these; whether a goal is
// on course is lib/goalTrack.ts, which passes these on.
import type { Goal, GoalsState, Planner, Track, TrackUpdate } from './goals';
import type { Holding, HoldingsState } from './holdings';

const DAY_MS = 86_400_000;
/** The day in India, where the prices are from. */
export const today = (now: Date = new Date()): string => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** The same day `n` months on, or the last day of a shorter month. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Months from a to b, with the part of a month as a fraction. 0 when b isn't later. */
export function monthsBetween(a: string, b: string): number {
  if (b <= a) return 0;
  const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number);
  let whole = (by - ay) * 12 + bm - am;
  if (addMonths(a, whole) > b) whole--;
  const from = addMonths(a, whole);
  return whole + daysBetween(from, b) / daysBetween(from, addMonths(a, whole + 1));
}

/** Today's price of something that will cost `cost` on `by`. */
export const inTodaysMoney = (cost: number, by: string, now: string, p: Planner): number => cost / (1 + p.inflation) ** (monthsBetween(now, by) / 12);

/** The last update of the plan being followed now; one from before it was changed doesn't count twice. */
export const latest = (t: Track): TrackUpdate | null => t.updates.filter(u => u.on >= t.from).at(-1) ?? null;

/** How many months a plan has. */
export const total = (t: Pick<Track, 'from' | 'by'>) => Math.max(1, Math.round(monthsBetween(t.from, t.by)));
/** Monthly payments due by `t`: the first on day one, the last a month before the end. */
export const paid = (t: number, n: number) => Math.min(n, Math.floor(t) + 1);
/** Everything that should have been put in by a day, counting what was there at the start. */
export const plannedPut = (t: Track, on: string): number => (on < t.from ? t.put : t.put + t.sip * paid(monthsBetween(t.from, on), total(t)));

/** What a goal counts as its own money: the last figure entered when it is followed, else what was saved for it. */
export const setAside = (g: Goal): number => (g.track ? latest(g.track)?.value ?? g.track.lump : g.saved);

const fundKey = (code: number | string, regular: boolean): string => `fund:${code}${regular ? '-R' : ''}`;
/** A regular plan has a key of its own: someone can hold both plans of a fund, for different goals. */
export const holdingKey = (h: Holding): string => (h.kind === 'fund' ? fundKey(h.code, h.plan === 'regular') : `${h.kind}:${h.symbol}`);
/** A goal's keys as the list stands now: when a holding is put right from direct to regular, or back, the goal keeps it. `others` are the
 *  other goals: someone with both plans of a fund in two goals who sells one has sold that goal's, and the plan that is left stays the other's alone. */
export function currentKeys(keys: string[], s: HoldingsState | null, others: Goal[] = []): string[] {
  const have = new Set((s?.holdings ?? []).map(holdingKey));
  return [...new Set(keys.map(k => {
    const code = /^fund:(\d+)(-R)?$/.exec(k);
    if (!code || have.has(k)) return k;
    const twin = fundKey(code[1], !code[2]);
    return have.has(twin) && !ownerOf(others, twin) ? twin : k;
  }))];
}
/** Practice shares and ETFs are virtual money, so they can't pay for a real goal. */
export const isReal = (h: Holding): boolean => h.kind === 'fund' || h.from !== 'paper';
export const realHoldings = (s: HoldingsState | null): Holding[] => s?.holdings.filter(isReal) ?? [];

/** Gives these holdings to one goal; any that belonged to another move. */
export function claim(s: GoalsState, id: number, keys: string[]): GoalsState {
  return { ...s, goals: s.goals.map(g => {
    const holds = g.id === id ? [...new Set(keys)] : holdsOf(g).filter(k => !keys.includes(k));
    return g.track ? { ...g, track: { ...g.track, holds } } : { ...g, holds: holds.length ? holds : undefined };
  }) };
}
/** A goal as it is kept once it is followed, or not any more: what is its own in the list goes with it. */
export const withTrack = (g: Goal, track: Track | undefined): Partial<Omit<Goal, 'id'>> =>
  (track ? { saved: g.saved, track: { ...track, holds: holdsOf(g) }, holds: undefined } : { track: undefined, holds: holdsOf(g).length ? holdsOf(g) : undefined });
/** What they own that is a goal's own, whether it is followed or not. */
export const holdsOf = (g: Goal): string[] => g.track?.holds ?? g.holds ?? [];
/** The goal a holding belongs to, if any. */
export const ownerOf = (goals: Goal[], key: string): Goal | null => goals.find(g => holdsOf(g).includes(key)) ?? null;
