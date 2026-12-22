import type { ReactNode } from 'react';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { StillLoading } from './StillLoading';

/** A grey block the size of what is coming. Wrap a group in <Loading> so it is announced once. */
export function Skeleton({ w = '100%', h = 16 }: { w?: number | string; h?: number | string }) {
  return <span className="nx-skel" style={{ width: w, height: h }} />;
}

export function Loading({ what, children }: { what: string; children: ReactNode }) {
  return <div role="status" aria-busy="true" className="nx-stack"><span className="nx-sr">Loading {what}…</span>{children}<StillLoading /></div>;
}

/** Rows of a list on their way. */
export function SkeletonRows({ rows = 4, what }: { rows?: number; what: string }) {
  return (
    <Loading what={what}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="nx-row nx-row-between"><div className="nx-stack" style={{ gap: 6, flex: 1 }}><Skeleton w={`${62 - (i % 3) * 9}%`} /><Skeleton w="34%" h={12} /></div><Skeleton w={72} /></div>
      ))}
    </Loading>
  );
}

/** Nothing here yet: says what will be, and how to start. */
export function EmptyState({ icon = 'info', title, children, actions, h: H = 'h3' }: { icon?: IconName; title: string; children?: ReactNode; actions?: ReactNode; /** 'h2' when it is all the page has under its title. */ h?: 'h2' | 'h3' }) {
  return (
    <div className="nx-state">
      <span className="nx-state-icon"><Icon name={icon} /></span>
      <div><H>{title}</H>{children ? <p>{children}</p> : null}{actions ? <div className="nx-state-actions">{actions}</div> : null}</div>
    </div>
  );
}

/** Something didn't load: says what, and what to do about it. It is announced, so its title needn't be a heading, which
 *  would be the wrong level on half the pages. */
export function ErrorState({ title, children, onRetry }: { title: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div className="nx-state nx-state-error" role="alert">
      <span className="nx-state-icon"><Icon name="offline" /></span>
      <div><strong className="nx-state-title">{title}</strong>{children ? <p>{children}</p> : null}{onRetry ? <div className="nx-state-actions"><Button size="sm" onClick={onRetry}>Try again</Button></div> : null}</div>
    </div>
  );
}
