'use client';
// What the pages that show someone's money share: the groups it goes into, and names.
import { KINDS, type Goal } from '@/lib/goalsSaved';
import type { Group } from '@/lib/money';
import '../money.css';

export const goalName = (g: Goal) => g.name.trim() || (KINDS.find(k => k.id === g.kind)?.label ?? 'Goal');
export const MOST = 1e11;

type Where = Group | 'free';
export const WHERE: Record<Where, { name: string; color?: string }> = {
  safety: { name: 'Emergency fund', color: 'var(--nx-ink-3)' },
  dated: { name: 'Goals with a date', color: 'var(--nx-s1)' },
  long: { name: 'Long term', color: 'var(--nx-s4)' },
  free: { name: 'Not in a goal' },
};
export const ORDER: Where[] = ['safety', 'dated', 'long', 'free'];
