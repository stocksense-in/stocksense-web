import type { ReactNode } from 'react';

/** One figure with its name, and a line on what it means. Put several in a <StatGrid>. */
export function Stat({ label, value, note, tip, large }: { label: string; value: ReactNode; note?: ReactNode; tip?: ReactNode; large?: boolean }) {
  return <div className={`nx-stat${large ? ' nx-stat-lg' : ''}`}><dt>{label}{tip}</dt><dd>{value}{note ? <small>{note}</small> : null}</dd></div>;
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <dl className="nx-stats">{children}</dl>;
}

/** Name on the left, figure on the right, a hairline between: for short lists of facts. */
export function Facts({ items }: { items: { label: ReactNode; value: ReactNode }[] }) {
  return <dl className="nx-facts">{items.map((f, i) => <div key={i}><dt>{f.label}</dt><dd className="nx-num">{f.value}</dd></div>)}</dl>;
}
