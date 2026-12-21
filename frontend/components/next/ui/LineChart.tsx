'use client';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { extent, linePath, nearestIndex, niceTicks, spread, type Num } from '@/lib/viz';

export interface Series { label: string; values: Num[]; /** Defaults to ink for one series, then the chart colours in order. */ color?: string }

const COLORS = ['var(--nx-s1)', 'var(--nx-s2)', 'var(--nx-s3)', 'var(--nx-s4)'];
const TOP = 10, BOTTOM = 26;

/**
 * Lines over time on one axis. Point, drag or use the arrow keys to read any date; `summary` says in
 * words what the line shows. A missing value leaves a gap. Up to four series.
 */
export function LineChart({ x, series, format, formatAxis = format, formatX, summary, height = 260, reference, axisLabels = 4 }: {
  x: (string | number)[]; series: Series[]; format: (v: number) => string; formatAxis?: (v: number) => string;
  formatX: (v: string | number, place: 'axis' | 'tip') => string; summary: string; height?: number;
  reference?: { value: number; label: string }; axisLabels?: number;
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

  const n = x.length;
  const g = useMemo(() => {
    const e = extent([...series.flatMap(s => s.values), reference?.value]);
    if (!e || n < 2) return null;
    const ticks = niceTicks(e[0], e[1], height < 200 ? 2 : 4);
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    const right = Math.max(...ticks.map(t => formatAxis(t).length)) * 7.2 + 12;
    const px = (i: number) => 4 + (i / (n - 1)) * (width - right - 8);
    const py = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (height - TOP - BOTTOM);
    return { ticks, right, px, py, paths: series.map(s => linePath(s.values, px, py)) };
  }, [series, reference?.value, n, width, height, formatAxis]);

  if (!g) return <p className="nx-note" style={{ minHeight: height, display: 'grid', placeItems: 'center' }}>There isn’t enough history to draw a chart yet.</p>;

  const color = (i: number) => series[i].color ?? (series.length === 1 ? 'var(--nx-ink)' : COLORS[i]);
  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setAt(nearestIndex((e.clientX - r.left - 4) / (width - g.right - 8), n));
  };
  const key = (e: KeyboardEvent) => {
    const i = at ?? n - 1, jump = Math.max(1, Math.round(n / 12));
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, PageUp: i - jump, PageDown: i + jump, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(n - 1, to)));
  };
  const labels = spread(n, width < 420 ? 3 : axisLabels);
  // The reference label goes to whichever end of the plot the lines leave clearer.
  const refRight = reference ? (() => {
    const y = g.py(reference.value) - 11, reach = Math.min(n, Math.ceil(((reference.label.length * 7 + 16) / (width - g.right)) * n));
    const gap = (from: number) => Math.min(...series.flatMap(s => s.values.slice(from, from + reach)).map(v => (typeof v === 'number' ? Math.abs(g.py(v) - y) : Infinity)));
    return gap(n - reach) > gap(0);
  })() : false;
  const readout = at === null ? '' : `${formatX(x[at], 'tip')}: ${series.map(s => `${series.length > 1 ? `${s.label} ` : ''}${typeof s.values[at] === 'number' ? format(s.values[at]) : 'no figure'}`).join(', ')}`;
  const tipLeft = at !== null && g.px(at) > (width - g.right) / 2;

  return (
    <div className="nx-stack" style={{ '--nx-gap': '8px' } as React.CSSProperties}>
      {series.length > 1 ? <div className="nx-legend">{series.map((s, i) => <span key={s.label}><i style={{ background: color(i) }} />{s.label}</span>)}</div> : null}
      <div ref={box} className="nx-chart" tabIndex={0} role="group" aria-label={summary} aria-describedby={hint}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        <svg height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {g.ticks.map(t => (
            <g key={t}>
              <line className="nx-chart-grid" x1={0} x2={width - g.right} y1={g.py(t)} y2={g.py(t)} />
              <text x={width} y={g.py(t) + 4} textAnchor="end">{formatAxis(t)}</text>
            </g>
          ))}
          {labels.map((i, k) => <text key={i} x={g.px(i)} y={height - 4} textAnchor={k === 0 ? 'start' : k === labels.length - 1 ? 'end' : 'middle'}>{formatX(x[i], 'axis')}</text>)}
          {reference ? <line className="nx-chart-ref" x1={0} x2={width - g.right} y1={g.py(reference.value)} y2={g.py(reference.value)} /> : null}
          {g.paths.map((d, i) => <path key={series[i].label} className="nx-chart-line" d={d} style={{ stroke: color(i) }} />)}
          {reference ? <text className="nx-chart-reflabel" x={refRight ? width - g.right - 4 : 4} textAnchor={refRight ? 'end' : 'start'} y={g.py(reference.value) - 7}>{reference.label}</text> : null}
          {at !== null ? <line className="nx-chart-cross" x1={g.px(at)} x2={g.px(at)} y1={TOP} y2={height - BOTTOM} /> : null}
          {series.map((s, i) => {
            const k = at ?? n - 1, v = s.values[k];
            return typeof v === 'number' ? <circle key={s.label} className="nx-chart-dot" cx={g.px(k)} cy={g.py(v)} r="5" style={{ fill: series.length === 1 ? 'var(--nx-brass-fill)' : color(i) }} /> : null;
          })}
        </svg>
        {at !== null ? (
          <div className="nx-chart-tip" aria-hidden="true" style={tipLeft ? { right: width - g.px(at) + 12 } : { left: g.px(at) + 12 }}>
            {series.map((s, i) => <div key={s.label}>{series.length > 1 ? <i style={{ background: color(i) }} /> : null}<b>{typeof s.values[at] === 'number' ? format(s.values[at]) : 'No figure'}</b>{series.length > 1 ? <span>{s.label}</span> : null}</div>)}
            <div><span>{formatX(x[at], 'tip')}</span></div>
          </div>
        ) : null}
        <span id={hint} className="nx-sr">Use the left and right arrow keys to read each point.</span>
        <span className="nx-sr" aria-live="polite">{readout}</span>
      </div>
    </div>
  );
}
