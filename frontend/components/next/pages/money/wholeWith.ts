// What is saved about someone's money, put to lib/whole.ts. Apart from useWhole, for a page that has the prices already.
import { mix } from '@/lib/goals';
import type { HoldingsState } from '@/lib/holdings';
import type { Money } from '@/lib/moneyStore';
import { wholeOf, type Whole } from '@/lib/whole';
import type { Row } from '@/lib/worth';

export const wholeWith = (m: Money, list: HoldingsState | null, rows: Row[], rest = m.now.rest): Whole =>
  wholeOf({ goals: m.goals, list, rows, rest, looseIn: m.state?.looseIn, unsure: !!m.now.ask, risk: m.risk, day: m.day, mix });
