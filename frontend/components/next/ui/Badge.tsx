import type { ComponentProps, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** `gain` and `loss` are only for money going up or down; use `alert` for warnings and `brass` for emphasis. */
export type BadgeTone = 'neutral' | 'brass' | 'alert' | 'ink' | 'gain' | 'loss';

export function Badge({ tone = 'neutral', icon, title, children }: { tone?: BadgeTone; icon?: IconName; title?: string; children: ReactNode }) {
  return <span className={`nx-badge${tone === 'neutral' ? '' : ` nx-badge-${tone}`}`} title={title}>{icon ? <Icon name={icon} size={14} /> : null}{children}</span>;
}

const LEVEL: Record<string, { bars: number; tone: string }> = {
  strong: { bars: 3, tone: ' nx-badge-ink' }, fair: { bars: 2, tone: ' nx-badge-brass' }, weak: { bars: 1, tone: ' nx-badge-alert' }, unclear: { bars: 0, tone: '' },
};

/** Strong, fair or weak against peers, as bars and a word: never green or red, which mean gain and loss. */
export function LevelBadge({ verdict, suffix = '' }: { verdict: string | null | undefined; suffix?: string }) {
  if (!verdict) return null;
  const l = LEVEL[verdict.toLowerCase()] ?? LEVEL.fair;
  return (
    <span className={`nx-badge nx-level${l.tone}`}>
      <span className="nx-level-bars" aria-hidden="true">{[5, 8, 11].map((h, i) => <i key={h} className={i < l.bars ? 'on' : ''} style={{ height: h }} />)}</span>
      {verdict[0].toUpperCase()}{verdict.slice(1)}{suffix}
    </span>
  );
}

/** A filter or suggestion that can be pressed. Pass `pressed` when it stays on. */
export function Chip({ pressed, icon, children, ...rest }: { pressed?: boolean; icon?: IconName; children: ReactNode } & ComponentProps<'button'>) {
  return <button type="button" className="nx-chip" aria-pressed={pressed} {...rest}>{icon ? <Icon name={icon} size={16} /> : null}{children}</button>;
}
