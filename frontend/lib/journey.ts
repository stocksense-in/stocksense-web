// The beginner's path through StockSense, worked out from what this browser has saved: learn, make a plan,
// practise, rehearse a real order, then shortlist real stocks. The classic look keeps the path it had.
// Someone who owns shares already has a shorter path (lib/owner.ts). Pure, tested in lib/journey.test.ts.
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
  /** Someone with a plan buys a fund first, so that is what they rehearse: where, and whether they have. */
  fund?: { href: string; been: boolean };
  /** Their plan holds funds and no companies they pick: where that plan is, and whether they follow it. */
  fundsOnly?: { href: string; followed: boolean };
  /** The lesson to go on with, so that the step opens it and not the list. */
  lesson?: { n: number; title: string; minutes: number; href: string };
}

export interface Step {
  id: 'learn' | 'goals' | 'profile' | 'practise' | 'order' | 'shortlist' | 'follow' | 'list' | 'checks' | 'spread' | 'selling' | 'rest';
  title: string;
  why: string;
  page: Page;
  /** Opens one thing on that page, such as a lesson, instead of the page. */
  href?: string;
  action: string;
  done: boolean;
  progress: string;
}

export function steps(f: JourneyFacts): Step[] {
  const classic = f.rehearsals === undefined; // its pages keep their own names
  return [
    {
      id: 'learn', title: 'Learn the basics', page: 'course', href: f.lesson?.href,
      action: f.lesson ? `${f.lesson.n === 1 ? 'Start' : 'Go on with'} lesson ${f.lesson.n}` : f.lessonsDone ? 'Continue the course' : 'Start the course',
      why: f.lesson ? `${f.lesson.title}, ${f.lesson.minutes} minutes.` : 'Nine short lessons: how buying a share works, what it costs, and the habits that keep mistakes small.',
      done: f.lessonsTotal > 0 && f.lessonsDone >= f.lessonsTotal, progress: `${f.lessonsDone} of ${f.lessonsTotal} lessons`,
    },
    // An amount asks for the time, the risk and the money itself, so the new look has no separate step for the profile.
    {
      id: 'goals', ...(classic
        ? { title: 'Set your goals', page: 'goals' as const, action: 'Plan a goal', why: 'What you are investing for decides how much goes into shares and how much a month you need.' }
        : { title: 'Make a plan for your money', page: f.goals ? 'goals' as const : 'invest' as const, action: 'Make a plan', why: 'Five questions. When you need the money decides the split between shares and steadier funds.' }),
      done: f.goals > 0, progress: f.goals ? `${f.goals} goal${f.goals === 1 ? '' : 's'}` : classic ? 'none yet' : 'no plan yet',
    },
    ...(classic ? [{
      id: 'profile' as const, title: 'Describe yourself as an investor', page: 'profile' as const, action: 'Set your profile',
      why: 'Your amount, horizon and risk set which stocks pass the checks and how much goes into each.',
      done: f.profile, progress: f.profile ? 'saved' : 'not set',
    }] : []),
    {
      id: 'practise', title: 'Practise with virtual money', page: 'paper', action: classic ? 'Make a paper trade' : f.fundsOnly ? 'Practise buying a fund' : 'Practise buying a share',
      why: 'Buy and sell at real prices with real charges before any rupee is at stake.',
      done: f.paperTrades > 0, progress: f.paperTrades ? `${f.paperTrades} trade${f.paperTrades === 1 ? '' : 's'}` : 'no trades yet',
    },
    // Where the real thing comes in: after practice, before looking for companies. Either rehearsal counts.
    ...(f.rehearsals === undefined ? [] : f.fund && !f.rehearsals ? [{
      id: 'order' as const, title: 'Rehearse your first fund purchase', page: 'sip' as const, href: f.fund.href, action: 'Start the rehearsal',
      why: 'Your plan starts with a fund. Go through what a fund app asks, from KYC to selling, with your numbers and nothing at stake.',
      done: f.fund.been, progress: f.fund.been ? 'rehearsed' : 'not yet',
    }] : [{
      id: 'order' as const, title: 'Rehearse a real order', page: 'order' as const, action: 'See the order screen',
      why: 'A broker’s screen asks more than Practice does. Make the usual mistakes here, where they’re free.',
      done: f.rehearsals > 0, progress: f.rehearsals ? `${f.rehearsals} rehearsed` : 'not yet',
    }]),
    // A plan with no companies in it ends with the plan. Someone who watches a company anyway keeps the step they have done.
    f.fundsOnly && !f.watched ? {
      id: 'follow', title: 'Follow your plan', page: 'goals', href: f.fundsOnly.href, action: 'Open your plan',
      why: 'Once your first payment has gone out, follow the plan here. Each month you see if you’re on course.',
      done: f.fundsOnly.followed, progress: f.fundsOnly.followed ? 'following' : 'not yet',
    } : {
      id: 'shortlist', title: 'Shortlist real stocks', page: 'premium', action: 'See stocks that fit',
      why: 'Find companies that pass your profile’s checks, read their analysis, and watch before buying.',
      done: f.watched > 0, progress: f.watched ? `${f.watched} watched` : 'nothing watched',
    },
  ];
}

/** The first step not yet done, or null when every step is. */
export function next(s: Step[]): Step | null {
  return s.find(x => !x.done) ?? null;
}

/** What Home says once every step of a path is done, and the one place it leads to. */
export interface Ending { title: string; why: string; action: string; page: Page; query?: string; href?: string }

export function ending(all: Step[], /** For an owner: where the usual path stands. */ usual: Step | null = null): Ending {
  const last = all.at(-1)?.id;
  if (last === 'rest') {
    return { title: 'You’ve looked over what you own', why: `Look again in a few months, or when you buy or sell.${usual ? ' Until then, the beginner’s path explains the rest.' : ''}`,
      ...(usual ? { action: usual.action, page: usual.page, href: usual.href } : { action: 'Open what I own', page: 'checkup' as const }) };
  }
  if (last === 'follow') {
    return { title: 'You’re set up', why: 'Look at your plan once a month and leave it alone in between. Before you put in more, there’s a short list to go through.',
      action: 'Before you use real money', page: 'sip', query: '#before-real' };
  }
  return { title: 'You’re set up', why: 'Keep practising, look at your goals once a month, and ask the seven questions about a company before every real purchase. When you’re ready for one, there’s a short list to go through.',
    action: 'Before you use real money', page: all.find(s => s.id === 'order')?.page ?? 'order', query: '#before-real' };
}

export const doneCount = (s: Step[]) => s.filter(x => x.done).length;
