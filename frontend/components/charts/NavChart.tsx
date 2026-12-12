'use client';
// A mutual fund's weekly NAV as a line (more than one line shares the axis).
// Plain SVG in the manner of components/charts/PaperValueChart.tsx: one shared axis, hover (or
// touch) shows the week's values. A missing week leaves a gap rather than a made-up point.
import { useMemo, useState } from 'react';
import { fmtDate } from '@/lib/mf';

const W = 640, PAD = 6;
const mono = { fontFamily: 'var(--f-mono)' } as const;

export interface ChartLine { label: string; color: string; values: (number | null)[]; dash?: string }

export function NavChart({ dates, lines, format, label, height = 170 }: {
  dates: string[]; lines: ChartLine[]; format: (v: number) => string; label: string; height?: number;
}) {
  const H = height;
  const [hover, setHover] = useState<number | null>(null);
  const chart = useMemo(() => {
    const all = lines.flatMap(l => l.values.filter((v): v is number => v != null));
    if (dates.length < 2 || all.length < 2) return null;
    const lo = Math.min(...all), hi = Math.max(...all);
    const span = hi - lo || 1;
    const x = (i: number) => PAD + (i / (dates.length - 1)) * (W - 2 * PAD);
    const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
    const paths = lines.map(l => {
      let d = '', pen = false;
      l.values.forEach((v, i) => {
        if (v == null) { pen = false; return; }
        d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
        pen = true;
      });
      return d.trim();
    });
    return { lo, hi, x, paths };
  }, [dates, lines, H]);

  if (!chart) {
    return (
      <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--cream-mute)' }}>
        Not enough NAV history to draw.
      </div>
    );
  }
  const n = dates.length;
  const pick = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setHover(Math.round(f * (n - 1)));
  };
  const at = hover == null ? null : hover / (n - 1);

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block', touchAction: 'pan-y' }}
          role="img" aria-label={label}
          onPointerMove={e => pick(e.clientX, e.currentTarget)} onPointerDown={e => pick(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}>
          {chart.paths.map((d, i) => (
            <path key={lines[i].label} d={d} fill="none" style={{ stroke: lines[i].color }} strokeWidth={i === 0 ? 2 : 1.5}
              strokeDasharray={lines[i].dash} vectorEffect="non-scaling-stroke" />
          ))}
          {hover != null && <line x1={chart.x(hover)} x2={chart.x(hover)} y1={0} y2={H} style={{ stroke: 'var(--cream-mute)' }} strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {hover != null && at != null && (
          <div style={{ position: 'absolute', top: 4, pointerEvents: 'none', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 4,
            padding: '5px 8px', fontSize: 10, lineHeight: 1.6, whiteSpace: 'nowrap', ...mono,
            ...(at > 0.5 ? { right: `${(1 - at) * 100}%`, marginRight: 8 } : { left: `${at * 100}%`, marginLeft: 8 }) }}>
            <div style={{ color: 'var(--cream-mute)' }}>Week to {fmtDate(dates[hover])}</div>
            {lines.map(l => (
              <div key={l.label} style={{ color: l.color }}>
                {lines.length > 1 ? `${l.label.length > 28 ? `${l.label.slice(0, 27)}…` : l.label} ` : ''}{l.values[hover] == null ? '—' : format(l.values[hover]!)}
              </div>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 9, color: 'var(--cream-mute)', marginTop: 6, ...mono }}>
        <span>{fmtDate(dates[0])}</span>
        <span>Low {format(chart.lo)} · High {format(chart.hi)}</span>
        <span>{fmtDate(dates[n - 1])}</span>
      </div>
    </div>
  );
}
