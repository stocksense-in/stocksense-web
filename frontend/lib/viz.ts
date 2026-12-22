// Geometry for the new interface's charts and meters: scales, axis ticks, paths, and where a figure
// sits against its healthy range. Pure, tested in lib/viz.test.ts.

export type Num = number | null | undefined;
const ok = (v: Num): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lowest and highest of the values that exist, or null when there are none. */
export function extent(values: Num[]): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (ok(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return lo <= hi ? [lo, hi] : null;
}

/** About `count` round axis values that cover lo to hi (…, 1,000, 1,200, 1,400, …). */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) { const pad = Math.abs(lo) * 0.05 || 1; lo -= pad; hi += pad; }
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find(m => m * mag >= raw - 1e-12) ?? 10) * mag;
  const first = Math.floor(lo / step), last = Math.ceil(hi / step);
  const out: number[] = [];
  for (let i = first; i <= last; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}

/** An SVG path through the points; a missing value breaks the line instead of being guessed. */
export function linePath(values: Num[], x: (i: number) => number, y: (v: number) => number): string {
  let d = '', pen = false;
  values.forEach((v, i) => {
    if (!ok(v)) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}

/** The point nearest to a horizontal position, 0 to 1 across the plot. */
export const nearestIndex = (fraction: number, n: number): number => Math.max(0, Math.min(n - 1, Math.round(fraction * (n - 1))));

/** `count` positions spread evenly over n points, first and last included. */
export function spread(n: number, count: number): number[] {
  if (n <= 0) return [];
  const k = Math.min(n, Math.max(2, count));
  return n === 1 ? [0] : [...new Set(Array.from({ length: k }, (_, i) => Math.round((i / (k - 1)) * (n - 1))))];
}

/** Where a value sits on a scale, 0 to 100, held inside the ends. */
export function position(v: number, min: number, max: number): number {
  if (!(max > min)) return 50;
  return Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
}

export type Band = 'below' | 'within' | 'above';
export const bandOf = (v: number, low: number, high: number): Band => (v < low ? 'below' : v > high ? 'above' : 'within');
