'use client';
import { useMemo } from 'react';
import { lessonHref } from '@/lib/addresses';
import { LESSONS, nextLesson, numberOf } from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { useFirstOrder } from '@/lib/firstOrderStore';
import { useFirstSip } from '@/lib/firstSipStore';
import { fundsOnly } from '@/lib/goals';
import { useGoals } from '@/lib/goalsStore';
import { useHoldings } from '@/lib/holdingsStore';
import { ending, next, steps, type Ending, type Step } from '@/lib/journey';
import { pageHref, PATHS } from '@/lib/nav';
import { onOwnerPath, ownerSteps } from '@/lib/owner';
import { useOwner } from '@/lib/ownerStore';
import { tradeCount } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { amountGiven } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { useWatchlist } from '@/lib/watchlist';

export const stepHref = (s: Step) => s.href ?? PATHS[s.page];

export interface Path {
  all: Step[];
  /** The next thing to do. For an owner whose own path is done, that is the usual path's next step. */
  now: Step | null;
  end: Ending;
  /** This is the short path for people who own shares already (lib/owner.ts). */
  owner: boolean;
  /** Real shares listed. */
  shares: number;
  /** Anything saved at all: they have been here before. */
  known: boolean;
  /** They have put in what they really own. */
  owns: boolean;
}

/** The path as this browser has it. Every page that says what comes next asks here, so they all say the same. */
export function usePath(): Path {
  const { progress } = useCourse();
  const after = useCourse('after').progress;
  const chosen = useOwner();
  const { state: goals } = useGoals();
  const { profile } = useProfile();
  const { portfolio } = usePaperPortfolio();
  const { state: holdings } = useHoldings();
  const { list } = useWatchlist();
  const [order] = useFirstOrder();
  const [sip] = useFirstSip();
  const lesson = nextLesson(progress);
  const goal = goals?.goals.find(g => g.track) ?? goals?.goals.at(-1);
  const risk = profile?.risk ?? 'moderate'; // as the goals page has it
  const only = useMemo(() => fundsOnly(goals?.goals ?? [], risk), [goals, risk]);
  const usual = steps({
    fundsOnly: goal && only ? { href: pageHref('goals', `?goal=${goal.id}`), followed: !!goal.track } : undefined,
    fund: goal && { href: pageHref('sip', `?goal=${goal.id}`), been: !!sip?.been || !!goal.track },
    lessonsDone: progress.done.length, lessonsTotal: LESSONS.length, goals: goals?.goals.length ?? 0,
    profile: profile !== null && amountGiven(profile), paperTrades: tradeCount(portfolio), watched: list.length, rehearsals: order?.tries ?? 0,
    lesson: lesson ? { n: numberOf(lesson), title: lesson.title, minutes: lesson.minutes, href: lessonHref(lesson.id) } : undefined,
  });
  const listed = holdings?.holdings ?? [], shares = listed.filter(h => h.kind === 'stock' && h.from !== 'paper').length;
  const owner = onOwnerPath(chosen, shares), later = next(usual);
  const all = !owner ? usual : ownerSteps({
    shares, holdings: listed.length, complete: !!holdings?.complete, seen: chosen.seen, plans: goals?.goals.length ?? 0,
    selling: { href: lessonHref('selling'), done: after.done.includes('selling') },
  });
  return {
    all, now: next(all) ?? later, end: ending(all, owner ? later : null), owner, shares, owns: !!holdings?.holdings.length,
    known: owner || progress.done.length > 0 || goals !== null || profile !== null || portfolio !== null || holdings !== null || list.length > 0,
  };
}
