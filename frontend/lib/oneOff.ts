// A figure with a one-off gain in it: what it is without the gain, to show beside it and to sort by. The API works both
// out (backend/stocksense/one_offs.py); the figure itself stays as the company filed it. Tested in lib/oneOff.test.ts.
import type { StockOut } from './api';

export type OfProfit = 'pe' | 'roe' | 'margin';
type Lifted = Pick<StockOut, 'one_off_gain'>;

const show = (id: OfProfit, v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${id === 'pe' ? '' : '%'}`;

/** What a figure is without the gain: "4.2% to 6.4%". Null when no gain touches it. */
export function withoutGain(s: Lifted, id: OfProfit): string | null {
  const f = s.one_off_gain?.figures[id];
  if (!f) return null;
  if (!f.without) return 'not known';
  // Where nothing says that it is one-off, the figure itself is the other end, and saying it again adds nothing
  const least = f.without[0], most = s.one_off_gain!.filed === false ? least : f.without[1];
  if (id === 'pe' && least <= 0) return most > 0 ? `${show(id, most)} or more, or none` : 'none, as the rest is a loss';
  const [a, b] = [Math.min(least, most), Math.max(least, most)].map(v => show(id, v));
  return a === b ? a : `${a} to ${b}`;
}

/** What to call it: a gain is only called one-off when the company files it apart. */
export const gainName = (s: Lifted): string => (s.one_off_gain?.filed === false ? 'May be one-off' : 'One-off gain');

/** "Without a one-off gain: 4.2% to 6.4%", for a line under the figure. Null when there is nothing to add. */
export function withoutLine(s: Lifted, id: OfProfit): string | null {
  const without = withoutGain(s, id);
  if (without === 'not known') return 'Some or most of it may not come again'; // or 0.7× would stand here like any other P/E
  return without === null ? null : `Without ${s.one_off_gain?.filed === false ? 'what may be one-off' : 'a one-off gain'}: ${without}`;
}

/** The figure to sort by: with a gain in it, the least that is left. Null, so last, when that isn't known or is a loss. */
export function careful(s: Lifted & Pick<StockOut, OfProfit>, id: OfProfit): number | null {
  const f = s.one_off_gain?.figures[id];
  if (!f) return s[id];
  const least = f.without?.[0] ?? null;
  return id === 'pe' && least !== null && least <= 0 ? null : least;
}
