// An order while it is being filled in. The page holds it, and the sheets that fill it in load after the page.
import { EMPTY_NOTE, type NoteDraft, type SaleWhy } from '@/lib/notes';
import type { FundTrade, Side, Trade } from '@/lib/paper';

export type Stop = 'none' | 'usual' | 'other';
export interface Draft {
  side: Side;
  symbol: string | null;
  step: 'pick' | 'form' | 'review' | 'done';
  /** What was typed; null until then, so the starting quantity can wait for the price. */
  qty: string | null;
  stop: Stop | null;
  otherStop: string;
  trade?: Trade;
  /** Buying: why, and what would make them sell. Selling: what did. */
  note: NoteDraft;
  why: SaleWhy | null;
}

export const newDraft = (side: Side, symbol: string | null, qty: number | null = null): Draft =>
  ({ side, symbol, step: symbol ? 'form' : 'pick', qty: qty === null ? null : String(qty), stop: null, otherStop: '', note: EMPTY_NOTE, why: null });

export interface FundDraft {
  side: Side;
  code: number | null;
  step: 'pick' | 'form' | 'review' | 'done';
  /** What was typed; undefined until then, so the starting amount can follow the cash. */
  amount?: number | null;
  trade?: FundTrade;
}
export const newFundDraft = (side: Side, code: number | null): FundDraft => ({ side, code, step: code === null ? 'pick' : 'form' });
