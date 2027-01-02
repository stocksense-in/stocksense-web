// The answers on Money to invest, kept while the site is open, so that reading about a fund and coming back doesn't lose them. Another
// page can put an amount here before it leads there. Nothing of it is saved or in an address.
import type { Mode } from '@/lib/invest';
import type { Fit } from '@/lib/wholePlan';

export interface Form {
  step: number; view?: 'ask' | 'plan';
  /** The goal this plan was saved as, and the answers it was saved with. `fit` is how it stood beside what they had then: the saved goal is part of that now. */
  saved?: { id: number; as: string; fit?: Fit | null; of?: string };
  mode?: Mode; amount?: number; years?: number; ready?: boolean; expenses?: number; setAside?: number; owes?: boolean;
  /** They’d rather have the index fund than pick companies. */ funds?: boolean;
  /** Split as if it were all they have. */ alone?: boolean;
}
let form: Form = { step: 1 };
export const kept = () => form;
export const keep = (patch: Partial<Form>): Form => (form = { ...form, ...patch });
