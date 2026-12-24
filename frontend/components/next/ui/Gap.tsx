import type { ReactNode } from 'react';

/** Something only the owner or a lawyer can write, marked so that nobody takes the page for finished. */
export function Gap({ who, children }: { who: 'owner' | 'lawyer'; children: ReactNode }) {
  return <mark className="nx-gap"><strong>{who === 'owner' ? 'For the owner to fill in: ' : 'For a lawyer to answer: '}</strong>{children}</mark>;
}
