'use client';
// lib/shareMoney.ts with what this browser has saved: the profile's amount, or else what they can put away each month.
import { useMemo } from 'react';
import { inCompanies } from './goals';
import { useGoals } from './goalsStore';
import { stockRhythm, yearsFor } from './invest';
import { amountGiven, sizing, type Profile } from './profile';
import { useProfile } from './profileStore';
import { shareMoney, type ShareMoney, type ShareRules } from './shareMoney';

export const SHARE_RULES: ShareRules = { inCompanies, yearsFor, stockRhythm, sizing };

/** Null without a profile, and while there is no amount of theirs. `of` is a profile that isn't saved yet. */
export function useShareMoney(of?: Profile): ShareMoney | null {
  const { profile: saved } = useProfile(), { state } = useGoals();
  const p = of ?? saved, budget = state?.monthlyBudget ?? null;
  return useMemo(() => (p ? shareMoney(p, amountGiven(p) ? p.capital : null, budget, SHARE_RULES) : null), [p, budget]);
}
