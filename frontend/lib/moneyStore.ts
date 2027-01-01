'use client';
// One person's money as this browser has it, for every page that asks for an amount. It keeps nothing of its own: the monthly
// amount is with the goals, what they have to invest is in the profile, and lib/money.ts adds them up. A change made through
// here is the same change everywhere.
import { useMemo } from 'react';
import { MONEY_RULES, type GoalsState } from './goals';
import { useGoals } from './goalsStore';
import { inTodaysMoney, monthsBetween, setAside, today } from './goalTrack';
import { month, now as adds, settle, type Rules } from './money';
import { amountGiven, confirmed } from './profileBook';
import { useProfile } from './profileStore';

export const RULES: Rules = { ...MONEY_RULES, setAside, monthsBetween, inTodaysMoney };

export function useMoney() {
  const { state, update, current } = useGoals();
  const { profile, update: setProfile } = useProfile();
  const day = today(), risk = profile?.risk ?? 'moderate', capital = profile && amountGiven(profile) ? profile.capital : null;
  const sums = useMemo(() => {
    const goals = state?.goals ?? [];
    return { goals, month: month(goals, state?.monthlyBudget ?? null, risk, day, RULES), now: adds(goals, capital, state?.loose, RULES) };
  }, [state, risk, day, capital]);
  return {
    ...sums, state, current, update, risk, day, capital,
    /** Whether anything at all is known. */
    known: sums.goals.length > 0 || sums.month.budget !== null || sums.now.rest !== null || sums.now.ask !== null,
    setMonthly: (v: number | null) => update({ ...current(), monthlyBudget: v && v > 0 ? v : null }),
    /** They chose what the profile's amount is. The profile stays as it was. */
    choose: (rest: number) => update(settle(current(), capital, rest)),
    /** They typed what is in no goal. The profile's amount is that same money, so it follows; a profile isn't made for it, because that would answer how they feel about a fall. */
    setRest: (v: number) => {
      const follows = v > 0 && profile;
      if (follows) setProfile(confirmed({ ...profile, capital: v }));
      update(settle(current(), follows ? v : capital, v));
    },
    /** The same for a changed state, before it is saved. */
    monthOf: (s: GoalsState) => month(s.goals, s.monthlyBudget, risk, day, RULES),
  };
}
export type Money = ReturnType<typeof useMoney>;
