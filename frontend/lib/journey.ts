// The beginner's path through StockSense, worked out from what this browser has saved: learn,
// set goals, describe yourself as an investor, practise, then shortlist real stocks.
// Pure, tested in lib/journey.test.ts.
import type { Page } from './types';

export interface JourneyFacts {
  lessonsDone: number;
  lessonsTotal: number;
  goals: number;
  profile: boolean;
  paperTrades: number;
  watched: number;
  /** Rehearsals of a real order taken to the end (/first-order). Left out by the classic look, which has no such step. */
  rehearsals?: number;
}

export interface Step {
  id: 'learn' | 'goals' | 'profile' | 'practise' | 'order' | 'shortlist';
  title: string;
  why: string;
  page: Page;
  action: string;
  done: boolean;
  progress: string;
}

export function steps(f: JourneyFacts): Step[] {
  const classic = f.rehearsals === undefined; // its pages keep their own names
  return [
    {
      id: 'learn', title: 'Learn the basics', page: 'course', action: f.lessonsDone ? 'Continue the course' : 'Start the course',
      why: 'Nine short lessons: how buying a share works, what it costs, and the habits that keep mistakes small.',
      done: f.lessonsTotal > 0 && f.lessonsDone >= f.lessonsTotal, progress: `${f.lessonsDone} of ${f.lessonsTotal} lessons`,
    },
    {
      id: 'goals', title: 'Set your goals', page: 'goals', action: 'Plan a goal',
      why: 'What you are investing for decides how much goes into shares and how much a month you need.',
      done: f.goals > 0, progress: f.goals ? `${f.goals} goal${f.goals === 1 ? '' : 's'}` : 'none yet',
    },
    {
      id: 'profile', title: 'Describe yourself as an investor', page: 'profile', action: 'Set your profile',
      why: classic ? 'Your amount, horizon and risk set which stocks pass the checks and how much goes into each.'
        : 'How much you have, how long you can leave it and how you’d take a fall decide which companies we show and how much goes into each.',
      done: f.profile, progress: f.profile ? 'saved' : 'not set',
    },
    {
      id: 'practise', title: 'Practise with virtual money', page: 'paper', action: classic ? 'Make a paper trade' : 'Practise buying a share',
      why: 'Buy and sell at real prices with real charges before any real rupee is at stake.',
      done: f.paperTrades > 0, progress: f.paperTrades ? `${f.paperTrades} trade${f.paperTrades === 1 ? '' : 's'}` : 'no trades yet',
    },
    // Where the screen of a real broker comes in: after practice, before looking for companies.
    ...(f.rehearsals === undefined ? [] : [{
      id: 'order' as const, title: 'Rehearse a real order', page: 'order' as const, action: 'See the order screen',
      why: 'A broker’s screen asks more than Practice does. Make the usual mistakes here, where they cost nothing.',
      done: f.rehearsals > 0, progress: f.rehearsals ? `${f.rehearsals} rehearsed` : 'not yet',
    }]),
    {
      id: 'shortlist', title: 'Shortlist real stocks', page: 'premium', action: 'See stocks that fit',
      why: 'Find companies that pass your profile’s checks, read their analysis, and watch them before buying.',
      done: f.watched > 0, progress: f.watched ? `${f.watched} watched` : 'nothing watched',
    },
  ];
}

/** The first step not yet done, or null when every step is. */
export function next(s: Step[]): Step | null {
  return s.find(x => !x.done) ?? null;
}

export const doneCount = (s: Step[]) => s.filter(x => x.done).length;
