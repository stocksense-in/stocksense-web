'use client';
// A page that is there before its scripts are. Its HTML holds what a first visit sees, and lib/opening.ts says for whom that is wrong.
import { useSearchParams } from 'next/navigation';
import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => {};
/** Whether what this browser has saved, and its address, can be read yet: not on the server, nor in the first moment of a page that came from there. */
export const useRead = () => useSyncExternalStore(never, () => true, () => false);

const NONE = new URLSearchParams();
function useAsked(): URLSearchParams {
  const params = useSearchParams(), read = useRead();
  return read ? params : NONE;
}
/** What follows the "?" in the address. Next's useSearchParams leaves the page out of the HTML, since the server can't know the answer. This one
 *  says "nothing" there, so the page is in it; put what a question changes in <FirstVisit>, and the page's address in lib/opening.ts. */
export const useQuery: () => URLSearchParams = typeof window === 'undefined' ? () => NONE : useAsked;

/** What a first visit sees. For anybody else `meanwhile` is shown until their own can be read. It stays around the same thing afterwards, so that nothing
 *  is drawn twice. */
export function FirstVisit({ meanwhile, children }: { meanwhile?: ReactNode; children: ReactNode }) {
  const read = useRead();
  return <>{read || !meanwhile ? null : <div className="nx-meanwhile">{meanwhile}</div>}<div className="nx-firstvisit" data-read={read || undefined}>{children}</div></>;
}

/** The same for words within a line: they keep their room and aren't seen. */
export function FirstWords({ children }: { children: ReactNode }) {
  return <span className="nx-firstwords" data-read={useRead() || undefined}>{children}</span>;
}
