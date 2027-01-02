'use client';
// Someone's money with what they own beside it, at today's prices: what every page that shows a total or judges a goal goes by. The sums are in
// lib/whole.ts. The goals here are as of today and not for saving: a page that changes one starts from current().
import { mix } from '@/lib/goals';
import type { HoldingsState } from '@/lib/holdings';
import { now as adds } from '@/lib/money';
import { RULES, useMoney, type Money } from '@/lib/moneyStore';
import { asOfToday, wholeOf, type Whole } from '@/lib/whole';
import type { Row } from '@/lib/worth';
import { useOwned, type Owned } from '../goals/useOwned';

export const wholeWith = (m: Money, list: HoldingsState | null, rows: Row[], rest = m.now.rest): Whole =>
  wholeOf({ goals: m.goals, list, rows, rest, looseIn: m.state?.looseIn, unsure: !!m.now.ask, risk: m.risk, day: m.day, mix });

export type WholeMoney = Money & { own: Owned; /** Undefined while prices load, and null when they didn't. */ whole: Whole | null | undefined; /** The same with another amount in no goal, before it is saved. */ wholeIf: (rest: number | null) => Whole };

export function useWhole(wanted = true): WholeMoney {
  const m = useMoney(), own = useOwned(wanted);
  const whole = !own.rows ? (own.state?.holdings.length || own.state?.cash ? undefined : wholeWith(m, null, [])) : own.failed && own.rows.some(r => r.value === null) ? null : wholeWith(m, own.state, own.rows);
  const wholeIf = (rest: number | null) => wholeWith(m, own.state, own.rows ?? [], rest);
  if (!whole) return { ...m, own, whole, wholeIf };
  const goals = whole.places.map(p => asOfToday(p, m.day));
  return { ...m, own, whole, wholeIf, goals, month: m.monthOf({ ...m.current(), goals }), now: adds(goals, m.capital, m.state?.loose, RULES) };
}
