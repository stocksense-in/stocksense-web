'use client';
import NextLink, { useLinkStatus } from 'next/link';
import { useState, type ComponentProps } from 'react';

/** A line across the top while the next page is on its way. It waits a moment, so a page that comes at once shows none. */
const Going = () => (useLinkStatus().pending ? <span className="nx-going" aria-hidden="true" /> : null);

const ASKED = /^\/(stocks|funds|themes)\/.|\?/;

/** A link inside the site. The server draws the page of a company, fund or theme when it is first asked for, so such a page
 *  isn't fetched because a link to it is on screen (a list has fifty), only once someone points at it or touches it. Nor is a page
 *  with a question in its address: Next would fetch the same page again for each question. */
export function Link({ onMouseEnter, onTouchStart, onFocus, children, ...rest }: ComponentProps<typeof NextLink>) {
  const [wanted, setWanted] = useState(false);
  if (typeof rest.href !== 'string' || !ASKED.test(rest.href)) return <NextLink onMouseEnter={onMouseEnter} onTouchStart={onTouchStart} onFocus={onFocus} {...rest}>{children}</NextLink>;
  return (
    <NextLink prefetch={wanted ? null : false} {...rest}
      onMouseEnter={e => { setWanted(true); onMouseEnter?.(e); }} onTouchStart={e => { setWanted(true); onTouchStart?.(e); }}
      onFocus={e => { setWanted(true); onFocus?.(e); }}>{children}<Going /></NextLink>
  );
}
