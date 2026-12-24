'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { extent, niceTicks, spread, type Num } from '@/lib/viz';

export interface Bar { label: string; value: Num; /** A share of the value, drawn inside it (profit within revenue). Below zero it is a loss. */ part?: Num }

const TOP = 22, BOTTOM = 26;

/** Amounts by period. Point at a bar or use the arrow keys to read it; `summary` says in words what it shows. */
export function BarChart({ bars, name, partName, format, formatAxis = format, summary, height = 240, values, detail }: {
  bars: Bar[]; name: string; partName?: string; format: (v: number) => string; formatAxis?: (v: number) => string; summary: string; height?: number;
  /** Write every figure above its bar (for up to about eight bars). */
  values?: boolean;
  /** More lines in the tooltip, such as the margin. */
  detail?: (i: number) => string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  const hint = useId();
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const n = bars.length;
  const e = extent([0, ...bars.flatMap(b => [b.value, b.part])]);
  if (!n || !e || e[0] === e[1]) return <p className="nx-note">There are no figures to draw yet.</p>;
  const ticks = niceTicks(e[0], e[1], 3);
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const right = values ? 0 : Math.max(...ticks.map(t => formatAxis(t).length)) * 7.2 + 12;
  const slot = (width - right) / n, w = Math.min(46, Math.max(4, slot * 0.66));
  const py = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (height - TOP - BOTTOM);
  const mid = (i: number) => slot * (i + 0.5);
  const labels = new Set(values || slot > 74 ? bars.map((_, i) => i) : spread(n, width < 420 ? 3 : 5));
  const rect = (i: number, v: number, wide: number) => ({ x: mid(i) - wide / 2, width: wide, y: Math.min(py(0), py(v)), height: Math.max(1, Math.abs(py(v) - py(0))), rx: 2 });
  const key = (ev: KeyboardEvent) => {
    const i = at ?? n;
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[ev.key];
    if (ev.key === 'Escape') setAt(null);
    if (to === undefined) return;
    ev.preventDefault();
    setAt(Math.max(0, Math.min(n - 1, to)));
  };
  const say = (v: Num) => (typeof v === 'number' ? format(v) : 'no figure');
  const b = at === null ? null : bars[at];
  const more = at === null ? [] : detail?.(at) ?? [];

  return (
    <div className="nx-stack" style={{ '--nx-gap': '8px' } as React.CSSProperties}>
      {partName ? <div className="nx-legend"><span><i data-box style={{ background: 'var(--nx-bar)' }} />{name}</span><span><i data-box style={{ background: 'var(--nx-ink)' }} />{partName}</span>{bars.some(x => (x.part ?? 0) < 0) ? <span><i data-box style={{ background: 'var(--nx-loss)' }} />Loss</span> : null}</div> : null}
      <div ref={box} className="nx-chart" tabIndex={0} role="group" aria-label={summary} aria-describedby={hint} onKeyDown={key} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
        onPointerMove={ev => setAt(Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - box.current!.getBoundingClientRect().left) / slot))))}>
        <svg height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {values ? null : ticks.map(t => <g key={t}><line className="nx-chart-grid" x1={0} x2={width - right} y1={py(t)} y2={py(t)} /><text x={width} y={py(t) + 4} textAnchor="end">{formatAxis(t)}</text></g>)}
          {bars.map((x, i) => (
            <g key={x.label} opacity={at === null || at === i ? 1 : 0.55}>
              {typeof x.value === 'number' ? <rect {...rect(i, x.value, w)} style={{ fill: partName ? 'var(--nx-bar)' : 'var(--nx-ink)' }} /> : null}
              {typeof x.part === 'number' ? <rect {...rect(i, x.part, w)} style={{ fill: x.part < 0 ? 'var(--nx-loss)' : 'var(--nx-ink)' }} /> : null}
              {values && typeof x.value === 'number' ? <text className="nx-chart-value" x={mid(i)} y={py(Math.max(0, x.value)) - 7} textAnchor="middle">{format(x.value)}</text> : null}
              {labels.has(i) ? <text x={mid(i)} y={height - 6} textAnchor={slot > 74 || values ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{x.label}</text> : null}
            </g>
          ))}
          <line className="nx-chart-zero" x1={0} x2={width - right} y1={py(0)} y2={py(0)} />
        </svg>
        {b && at !== null ? (
          <div className="nx-chart-tip" aria-hidden="true" style={at > n / 2 ? { right: width - mid(at) + w / 2 + 6 } : { left: mid(at) + w / 2 + 6 }}>
            <div><b>{say(b.value)}</b><span>{name}</span></div>
            {partName ? <div><b>{say(b.part)}</b><span>{partName}</span></div> : null}
            {more.map(m => <div key={m}><span>{m}</span></div>)}
            <div><span>{b.label}</span></div>
          </div>
        ) : null}
        <span id={hint} className="nx-sr">Use the left and right arrow keys to read each bar.</span>
        <span className="nx-sr" aria-live="polite">{b ? `${b.label}: ${name} ${say(b.value)}${partName ? `, ${partName} ${say(b.part)}` : ''}${more.map(m => `, ${m}`).join('')}` : ''}</span>
      </div>
    </div>
  );
}
