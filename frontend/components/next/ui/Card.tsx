import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type Tone = 'default' | 'brass' | 'alert' | 'plain';

/** A panel. Use one per group of related things; inside it, separate with space or hairlines, not more cards. */
export function Card({ tone = 'default', pad = true, as: Tag = 'section', className = '', ...rest }: { tone?: Tone; pad?: boolean; as?: 'section' | 'div' | 'article' | 'aside' } & ComponentPropsWithoutRef<'section'>) {
  return <Tag className={`nx-card${tone === 'default' ? '' : ` nx-card-${tone}`}${pad ? ' nx-card-pad' : ''} ${className}`.trim()} {...rest} />;
}

/** A section's title, one line on what it shows, and its control on the right. */
export function SectionHeader({ title, sub, action, tip, level = 2, large, id }: {
  title: ReactNode; sub?: ReactNode; action?: ReactNode; tip?: ReactNode; level?: 2 | 3; large?: boolean; id?: string;
}) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className={`nx-sechead${large ? ' nx-sechead-lg' : ''}`}>
      <div style={{ minWidth: 0 }}>
        <H id={id}>{title}{tip}</H>
        {sub ? <p>{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}
