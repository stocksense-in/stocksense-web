'use client';
// The rule, laid along time: a tick for every decision, a needle at today, and the line only as far as
// it has been lived. At the end the same rule gets its dates and what came after.
import { useEffect, useRef, useState } from 'react';
import type { CrashEpisode } from '@/lib/api';
import { shortDate, type Move } from '@/lib/crash';
import { linePath } from '@/lib/viz';

const TOP = 12, SIDE = 10, RIGHT = 44, RULE = 14;
const time = (iso: string) => Date.parse(iso);

export function Timeline({ ep, at, moves, summary, ended }: { ep: CrashEpisode; at: number; moves: Move[]; summary: string; ended?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(220, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const start = ep.steps[0], today = ep.steps[at];
  const last = ended ? ep.path[ep.path.length - 1][0] : ep.end;
  const height = width < 480 ? (ended ? 220 : 180) : 260, base = height - (ended ? 28 : 6);
  const seen = ep.path.filter(([d]) => d <= (ended ? last : today.date));
  const worth = (close: number) => (100 * close) / start.close;
  const top = Math.max(120, Math.ceil(Math.max(...seen.map(([, c]) => worth(c))) / 20) * 20);
  const x = (iso: string) => SIDE + ((time(iso) - time(start.date)) / (time(last) - time(start.date))) * (width - SIDE - RIGHT);
  const y = (v: number) => TOP + (1 - v / top) * (base - RULE - TOP);
  const path = (pts: [string, number][]) => linePath(pts.map(p => worth(p[1])), i => x(pts[i][0]), y);
  const lived = seen.filter(([d]) => d <= ep.end), after = seen.filter(([d]) => d >= ep.end);
  const nx = x(today.date), ny = y(worth(today.close));
  // Dates at even spaces, so the rule reads as time.
  const gaps = width < 480 ? 2 : 4;
  const labels = ended ? Array.from({ length: gaps + 1 }, (_, i) => new Date(time(start.date) + (i / gaps) * (time(last) - time(start.date))).toISOString().slice(0, 10)) : [];

  return (
    <div ref={box} className="nx-chart cr-time" role="img" aria-label={summary}>
      <svg height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {[50, 100, 150].filter(v => v < top).map(v => (
          <g key={v}>
            <line className={v === 100 ? 'nx-chart-ref' : 'nx-chart-grid'} x1={SIDE} x2={width - RIGHT} y1={y(v)} y2={y(v)} />
            <text x={width} y={y(v) + 4} textAnchor="end">₹{v}</text>
          </g>
        ))}
        <line className="cr-rule" x1={SIDE} x2={width - RIGHT} y1={base} y2={base} />
        {ep.steps.map((s, i) => <line key={s.date} className="cr-tick" data-past={i <= at || undefined} x1={x(s.date)} x2={x(s.date)} y1={base} y2={base - (i % 4 === 0 ? 10 : 6)} />)}
        {labels.map((d, i) => <text key={d} x={x(d)} y={height - 6} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}>{shortDate(d)}</text>)}
        {ended ? <path className="nx-chart-line cr-after" d={path(after)} /> : null}
        <path className={`nx-chart-line cr-line${ended ? ' cr-draw' : ''}`} pathLength={ended ? 1 : undefined} d={path(lived)} />
        {ended ? <text className="nx-chart-reflabel" x={Math.min(nx + 6, width - RIGHT - 124)} y={base - RULE - 4}>After your last day</text> : null}
        <g className="cr-needle" style={{ transform: `translateX(${nx}px)` }}>
          <line x1={0} x2={0} y1={ny} y2={base} />
          <rect x={-2} y={base - 16} width={4} height={21} rx={2} />
        </g>
        {moves.map(m => (
          <g key={m.at} className="cr-move" transform={`translate(${x(ep.steps[m.at].date).toFixed(1)},${y(worth(ep.steps[m.at].close)).toFixed(1)})`}>
            <circle r={8} /><path d={m.do === 'sell' ? 'M-3.5 0h7' : 'M-3.5 0h7M0-3.5v7'} />
          </g>
        ))}
        {ended ? null : <circle className="nx-chart-dot cr-dot" r={6} style={{ transform: `translate(${nx}px, ${ny}px)` }} />}
      </svg>
      <p className="cr-key" aria-hidden="true">What ₹100 put in on day one is worth.{moves.some(m => m.do === 'sell') ? <span><i>−</i>You sold</span> : null}{moves.some(m => m.do === 'add') ? <span><i>+</i>You put money in</span> : null}</p>
    </div>
  );
}
