import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** More on something, out of the way until it is wanted. The summary says what is inside. */
export function Disclosure({ summary, children, plain }: { summary: ReactNode; children: ReactNode; /** The summary brings its own layout. */ plain?: boolean }) {
  return (
    <details className="nx-more">
      <summary className={plain ? 'nx-more-plain' : undefined}>{summary}<Icon name="chevron-down" size={18} /></summary>
      <div className="nx-more-body">{children}</div>
    </details>
  );
}
