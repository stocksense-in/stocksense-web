'use client';
import NextLink, { useLinkStatus } from 'next/link';
import { useState, useSyncExternalStore, type ComponentProps } from 'react';

/** A line across the top while the next page is on its way. It waits a moment, so a page that comes at once shows none. */
const Going = () => (useLinkStatus().pending ? <span className="nx-going" aria-hidden="true" /> : null);

// Next fetches the page behind every link on screen, twice over, as soon as this one runs: about ten of them from the bars alone, 50 kB, in the same
// seconds as this page's own figures. On mobile data they wait until the page has had time for those. Somebody who asked their phone to save
// data pays for none of it until they touch a link.
const AFTER_MS = 5000;
let quiet = false, timer: ReturnType<typeof setTimeout> | undefined;
const waiting = new Set<() => void>();
function onQuiet(tell: () => void) {
  waiting.add(tell);
  if (!quiet && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) timer ??= setTimeout(() => { quiet = true; waiting.forEach(f => f()); }, AFTER_MS);
  return () => { waiting.delete(tell); };
}
const useQuiet = () => useSyncExternalStore(onQuiet, () => quiet, () => false);

const ASKED = /^\/(stocks|funds|themes)\/.|\?/;

/** A link inside the site. The server draws the page of a company, fund or theme when it is first asked for, so such a page
 *  isn't fetched because a link to it is on screen (a list has fifty), only once someone points at it or touches it. Nor is a page
 *  with a question in its address: Next would fetch the same page again for each question. */
export function Link({ onMouseEnter, onTouchStart, onFocus, children, ...rest }: ComponentProps<typeof NextLink>) {
  const [wanted, setWanted] = useState(false);
  const later = useQuiet(), asked = typeof rest.href === 'string' && ASKED.test(rest.href);
  return (
    <NextLink prefetch={wanted || (later && !asked) ? null : false} {...rest}
      onMouseEnter={e => { setWanted(true); onMouseEnter?.(e); }} onTouchStart={e => { setWanted(true); onTouchStart?.(e); }}
      onFocus={e => { setWanted(true); onFocus?.(e); }}>{children}<Going /></NextLink>
  );
}
