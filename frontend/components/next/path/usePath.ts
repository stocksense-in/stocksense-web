'use client';
import { lessonHref } from '@/lib/addresses';
import { LESSONS, nextLesson, numberOf } from '@/lib/course';
import { useCourse } from '@/lib/courseStore';
import { useFirstOrder } from '@/lib/firstOrderStore';
import { useFirstSip } from '@/lib/firstSipStore';
import { useGoals } from '@/lib/goalsStore';
import { useHoldings } from '@/lib/holdingsStore';
import { next, steps, type Step } from '@/lib/journey';
import { pageHref, PATHS } from '@/lib/nav';
import { tradeCount } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { amountGiven } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { useWatchlist } from '@/lib/watchlist';

export const stepHref = (s: Step) => s.href ?? PATHS[s.page];

/** The beginner's path as this browser has it. Every page that says what comes next asks here, so they all say the same. */
export function usePath(): { all: Step[]; now: Step | null; /** Anything saved at all: they have been here before. */ known: boolean; /** They have put in what they really own. */ owns: boolean } {
  const { progress } = useCourse();
  const { state: goals } = useGoals();
  const { profile } = useProfile();
  const { portfolio } = usePaperPortfolio();
  const { state: holdings } = useHoldings();
  const { list } = useWatchlist();
  const [order] = useFirstOrder();
  const [sip] = useFirstSip();
  const lesson = nextLesson(progress);
  const goal = goals?.goals.find(g => g.track) ?? goals?.goals.at(-1);
  const all = steps({
    fund: goal && { href: pageHref('sip', `?goal=${goal.id}`), been: !!sip?.been || !!goal.track },
    lessonsDone: progress.done.length, lessonsTotal: LESSONS.length, goals: goals?.goals.length ?? 0,
    profile: profile !== null && amountGiven(profile), paperTrades: tradeCount(portfolio), watched: list.length, rehearsals: order?.tries ?? 0,
    lesson: lesson ? { n: numberOf(lesson), title: lesson.title, minutes: lesson.minutes, href: lessonHref(lesson.id) } : undefined,
  });
  return {
    all, now: next(all), owns: !!holdings?.holdings.length,
    known: progress.done.length > 0 || goals !== null || profile !== null || portfolio !== null || holdings !== null || list.length > 0,
  };
}
