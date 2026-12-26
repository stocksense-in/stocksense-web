// The short path for someone who already owns shares, often from a tip, and is worried about them: list them, read the checks,
// see how much sits in one company, learn what to do when one is down, then split the rest of the money. Every step opens a page
// that is there for everyone. Nothing here says to buy or sell. Pure, tested in lib/owner.test.ts.
import type { Step } from './journey';

/** What only this path asks about, because nothing else in the browser shows that it was read. */
export type Seen = 'checks' | 'spread';
/** `path` is there only when someone chose; without it, the path follows from whether shares are listed. */
export interface OwnerState { version: 1; path?: 'owner' | 'usual'; seen: Seen[] }

export const emptyOwner = (): OwnerState => ({ version: 1, seen: [] });

const SEEN: Seen[] = ['checks', 'spread'];

/** Anything damaged reads as never chosen, never seen. */
export function parseOwner(raw: string | null): OwnerState {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (v?.version !== 1) return emptyOwner();
    return { version: 1, ...(v.path === 'owner' || v.path === 'usual' ? { path: v.path } : {}), seen: SEEN.filter(x => Array.isArray(v.seen) && v.seen.includes(x)) };
  } catch {
    return emptyOwner();
  }
}

/** Which path to show. `shares` counts the real ones listed: practice shares and a first index fund make nobody a worried owner. */
export const onOwnerPath = (s: OwnerState, shares: number): boolean => (s.path ? s.path === 'owner' : shares > 0);

/** One press either way. A choice that is what they would get anyway isn't kept, so that shares listed later still count. */
export function choosePath(s: OwnerState, owner: boolean, shares: number): OwnerState {
  const { version, seen } = s;
  return owner === shares > 0 ? { version, seen } : { version, seen, path: owner ? 'owner' : 'usual' };
}

export const saw = (s: OwnerState, what: Seen): OwnerState => (s.seen.includes(what) ? s : { ...s, seen: [...s.seen, what] });

/** Nothing to keep: the browser's entry goes too. */
export const isEmpty = (s: OwnerState): boolean => !s.path && !s.seen.length;

/** From this many holdings the check-up judges how they are spread. The same as SPREAD_FROM in lib/checkup.ts, which is too much to load for one number. */
export const JUDGED_FROM = 3;

export interface OwnerFacts {
  shares: number;       // real shares listed
  holdings: number;     // everything listed, as the check-up counts it
  complete: boolean;    // they said the list is all of it
  seen: Seen[];
  selling: { href: string; done: boolean }; // the lesson on selling
  plans: number;
}

export function ownerSteps(f: OwnerFacts): Step[] {
  const judged = f.holdings >= JUDGED_FROM || (f.complete && f.holdings > 0);
  const listed = f.shares > 0, checks = listed && f.seen.includes('checks'), spread = listed && f.seen.includes('spread');
  return [
    {
      id: 'list', title: 'List what you own', page: 'checkup', action: 'List my shares',
      why: 'How many you have and what you paid, by hand or from your broker’s file. It stays in this browser.',
      done: listed, progress: listed ? `${f.shares} listed` : 'none listed yet',
    },
    {
      id: 'checks', title: 'See what the checks say', page: 'checkup', action: 'See the checks',
      why: 'Each company goes through seven questions. Whatever is worth a look comes first, with the reason.',
      done: checks, progress: checks ? 'read' : 'not yet',
    },
    {
      id: 'spread', title: 'Check how much is in one company', page: 'checkup',
      // The sheet opens by itself once there is something to judge.
      ...(judged ? { href: '/checkup?look=company', action: 'See the biggest one', why: 'If most of your money is in one share, its bad year is yours too. See how much the biggest one holds.' }
        : { action: 'Finish the list', why: 'With one or two on the list it says little. Add your other shares, funds and cash, or say that’s everything.' }),
      done: spread, progress: spread ? 'read' : judged || !listed ? 'not yet' : 'needs the whole list',
    },
    {
      id: 'selling', title: 'Know what to do when one is down', page: 'course', href: f.selling.href, action: 'Read the lesson',
      why: 'A fall alone is no reason to sell, or to buy more. Five minutes on what is.',
      done: f.selling.done, progress: f.selling.done ? 'lesson done' : 'one lesson',
    },
    {
      id: 'rest', title: 'Split the rest of your money', page: 'invest', action: 'See a split',
      why: 'For money you haven’t put in yet. Five questions show how much could go into shares and how much into steadier funds.',
      done: f.plans > 0, progress: f.plans ? `${f.plans} goal${f.plans === 1 ? '' : 's'}` : 'no plan yet',
    },
  ];
}
