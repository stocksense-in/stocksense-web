import { extent, linePath, type Num } from '@/lib/viz';

/** The shape of a series beside its latest figure. Decorative: the figure itself must be written next to it. */
export function Sparkline({ values, width = 72, height = 24, step }: { values: Num[]; width?: number; height?: number; step?: boolean }) {
  const e = extent(values);
  if (!e || values.length < 2) return <span style={{ width, height }} />;
  const [lo, hi] = e, span = hi - lo || 1;
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 6);
  const y = (v: number) => height - 3 - ((v - lo) / span) * (height - 6);
  const d = step
    ? values.reduce<string>((p, v, i) => (typeof v !== 'number' ? p : p ? `${p}H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(i).toFixed(1)},${y(v).toFixed(1)}`), '')
    : linePath(values, x, y);
  const last = values[values.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--nx-ink-3)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      {typeof last === 'number' ? <circle cx={x(values.length - 1)} cy={y(last)} r="2.5" fill="var(--nx-brass-fill)" /> : null}
    </svg>
  );
}
