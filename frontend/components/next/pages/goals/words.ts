// How a followed goal's days and sums are written.
import type { Goal, Track } from '@/lib/goals';
import { inWords } from '@/lib/inr';
import { rupees } from '../plan/basics';

export type Followed = Goal & { track: Track };
export const nice = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const monthOf = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
export const MOST = 1e11;
/** A sum years away isn't known to the rupee. */
export const about = (v: number) => (v >= 1e6 ? `₹${inWords(Math.round(v / (v >= 1e7 ? 1e5 : 1e3)) * (v >= 1e7 ? 1e5 : 1e3))}` : rupees(Math.round(v / (v >= 100_000 ? 1000 : 100)) * (v >= 100_000 ? 1000 : 100)));
/** "₹5.3 to 5.38 lakh": short enough for a phone's table. */
export const range = (low: number, high: number) => {
  const [unit, word] = high >= 1e7 ? [1e7, ' crore'] : high >= 1e5 ? [1e5, ' lakh'] : [1, ''];
  const say = (v: number) => (v / unit).toLocaleString('en-IN', { maximumFractionDigits: unit > 1 ? 2 : 0 });
  return `₹${say(low)} to ${say(high)}${word}`;
};
