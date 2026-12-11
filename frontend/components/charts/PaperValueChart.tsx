'use client';
// The paper portfolio's value at each day's close, beside the same starting money in NIFTY 50.
// Plain SVG in the manner of components/company/PriceChart.tsx: one ₹ axis, so both lines compare
// directly. Hover (or touch) shows the day's values.
import { useMemo, useState } from 'react';
import type { DayValue } from '@/lib/paper';
import { fmtPct, fmtRupees } from '@/lib/api';

const W = 640, H = 150, PAD = 6;
const mono = { fontFamily: 'var(--f-mono)' } as const;
const day = (t: number) => new Date(t * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

export function PaperValueChart({ series }: { series: DayValue[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const chart = useMemo(() => {
    if (series.length < 2) return null;
    const all = series.flatMap(d => (d.nifty == null ? [d.value] : [d.value, d.nifty]));
    const lo = Math.min(...all), hi = Math.max(...all);
    const span = hi - lo || 1;
    const x = (i: number) => PAD + (i / (series.length - 1)) * (W - 2 * PAD);
    const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
    const path = (pick: (d: DayValue) => number | null) => series
      .map((d, i) => ({ v: pick(d), i }))
      .filter((p): p is { v: number; i: number } => p.v != null)
      .map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    const first = series[0], last = series[series.length - 1];
    return {
      x, y, lo, hi,
      mine: path(d => d.value),
      nifty: series.some(d => d.nifty != null) ? path(d => d.nifty) : null,
      mineChange: (last.value / first.value - 1) * 100,
      niftyChange: last.nifty != null && first.nifty ? (last.nifty / first.nifty - 1) * 100 : null,
    };
  }, [series]);

  if (!chart) return null;
  const first = series[0], last = series[series.length - 1];
  const at = hover == null ? null : series[hover];
  const pick = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setHover(Math.round(f * (series.length - 1)));
  };

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div className="ct" style={{ marginBottom: 0 }}>Portfolio value by day</div>
        <div style={{ display: 'flex', gap: 14, fontSize: 10, color: 'var(--cream-dim)', ...mono }}>
          <span><svg width="16" height="6" aria-hidden><line x1="0" y1="3" x2="16" y2="3" style={{ stroke: 'var(--gold)' }} strokeWidth="2" /></svg> Your portfolio {fmtPct(chart.mineChange, 2, true)}</span>
          {chart.nifty && (
            <span><svg width="16" height="6" aria-hidden><line x1="0" y1="3" x2="16" y2="3" style={{ stroke: 'var(--cream-dim)' }} strokeWidth="2" strokeDasharray="4 3" /></svg> NIFTY 50 {chart.niftyChange == null ? '' : fmtPct(chart.niftyChange, 2, true)}</span>
          )}
        </div>
      </div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: 150, display: 'block', touchAction: 'pan-y' }}
          role="img" aria-label={`Portfolio value from ${fmtRupees(first.value, 0)} on ${day(first.t)} to ${fmtRupees(last.value, 0)} on ${day(last.t)}`
            + (last.nifty != null ? `; the same money in NIFTY 50 would be ${fmtRupees(last.nifty, 0)}` : '')}
          onPointerMove={e => pick(e.clientX, e.currentTarget)} onPointerDown={e => pick(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}>
          <line x1={0} x2={W} y1={chart.y(first.value)} y2={chart.y(first.value)} style={{ stroke: 'var(--border)' }} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {chart.nifty && <path d={chart.nifty} fill="none" style={{ stroke: 'var(--cream-dim)' }} strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
          <path d={chart.mine} fill="none" style={{ stroke: 'var(--gold)' }} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          {hover != null && <line x1={chart.x(hover)} x2={chart.x(hover)} y1={0} y2={H} style={{ stroke: 'var(--cream-mute)' }} strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {at && hover != null && (
          <div style={{ position: 'absolute', top: 4, pointerEvents: 'none', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 4,
            padding: '5px 8px', fontSize: 10, lineHeight: 1.6, whiteSpace: 'nowrap', ...mono,
            ...(hover / (series.length - 1) > 0.5 ? { right: `${(1 - hover / (series.length - 1)) * 100}%`, marginRight: 8 } : { left: `${(hover / (series.length - 1)) * 100}%`, marginLeft: 8 }) }}>
            <div style={{ color: 'var(--cream-mute)' }}>{hover === 0 ? `${day(at.t)} · first trade` : `${day(at.t)} close`}</div>
            <div style={{ color: 'var(--cream)' }}>Yours {fmtRupees(at.value, 0)}</div>
            {at.nifty != null && <div style={{ color: 'var(--cream-dim)' }}>NIFTY 50 {fmtRupees(at.nifty, 0)}</div>}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--cream-mute)', marginTop: 6, ...mono }}>
        <span>{day(first.t)}</span>
        <span>Low {fmtRupees(chart.lo, 0)} · High {fmtRupees(chart.hi, 0)}</span>
        <span>{day(last.t)}</span>
      </div>
      <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 4 }}>
        Cash plus the shares held at each day&apos;s closing price{chart.nifty ? '; NIFTY 50 shows the same starting money put in the index' : ''}.
      </div>
    </div>
  );
}
