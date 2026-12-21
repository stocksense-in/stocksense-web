import type { ReactNode } from 'react';
import { position } from '@/lib/viz';

/** Shares of a whole, or sizes to compare, largest story first. The figure is written; the bar only helps compare. */
export function BarList({ items, max }: { items: { label: string; note?: string; value: number; shown: ReactNode }[]; max: number }) {
  return (
    <ul className="nx-bars">
      {items.map(x => (
        <li key={x.label}>
          <div className="nx-row nx-row-between"><span>{x.label}{x.note ? <small>{x.note}</small> : null}</span><strong className="nx-num">{x.shown}</strong></div>
          <div className="nx-bar" aria-hidden="true"><span style={{ width: `${position(x.value, 0, max)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Moves up and down from a shared zero line: gains to the right in green, losses to the left in red. */
export function MoveBars({ items }: { items: { label: string; pct: number; shown: ReactNode; title?: string }[] }) {
  const max = Math.max(0.5, ...items.map(x => Math.abs(x.pct)));
  return (
    <ul className="nx-moves">
      {items.map(x => (
        <li key={x.label} title={x.title}>
          <span className="nx-moves-name">{x.label}</span>
          <span className="nx-moves-track" aria-hidden="true"><i data-dir={x.pct < 0 ? 'down' : 'up'} style={{ width: `${(Math.abs(x.pct) / max) * 50}%` }} /></span>
          {x.shown}
        </li>
      ))}
    </ul>
  );
}
