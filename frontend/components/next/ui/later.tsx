'use client';
// Parts of a page that nobody sees when it opens: a sheet behind a button, a tab that isn't the first. Their code is left out of
// the page's first load and fetched once the page has settled, so it is there by the time somebody presses. Pressing sooner fetches it at once.
// When it can't be had, as when the connection goes, the part says so and can be tried again. The page around it stays.
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Card } from './Card';
import { Dialog } from './Dialog';
import { ErrorState, SkeletonRows } from './State';

const SETTLED_MS = 2500;

/** Runs once the page has had time to load what it opened with. Code it fetches may fail to come: whoever needs it then asks again. */
export function useLater(run: () => unknown) {
  useEffect(() => {
    const t = setTimeout(() => { Promise.resolve(run()).catch(() => {}); }, SETTLED_MS);
    return () => clearTimeout(t);
  }, [run]);
}

/** Code that isn't needed yet. It comes at once when `wanted`, and otherwise when the page has settled. Undefined until it is there and null when
 *  it couldn't be had; the second value tries again. `load` has to be the same function every time. */
export function useLoaded<T>(load: () => Promise<T>, wanted: boolean): [T | null | undefined, () => void] {
  const [got, setGot] = useState<{ it: T } | null>();
  const get = useCallback(() => { load().then(it => setGot(old => old ?? { it }), () => setGot(old => old ?? null)); }, [load]);
  const again = useCallback(() => { setGot(old => old ?? undefined); get(); }, [get]);
  useLater(get);
  useEffect(() => { if (wanted) get(); }, [wanted, get]);
  return [got && got.it, again];
}

const Lost = ({ onRetry }: { onRetry: () => void }) => <ErrorState title="This part didn’t load" onRetry={onRetry}>Check your connection, then try again. The rest of the page is still here.</ErrorState>;

/** A sheet that is always in its page, open or not. */
export function laterSheet<P extends { open: boolean; onClose: () => void }>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  function Again(props: P) {
    const [Found, again] = useLoaded(load, props.open);
    return Found ? <Found {...props} /> : Found === null ? <Dialog open={props.open} onClose={props.onClose} title="Not here yet"><Lost onRetry={again} /></Dialog> : null;
  }
  // `loading` gives the sheet a boundary of its own. Without one the whole page would be hidden while the code comes, and lose its focus.
  const Sheet = dynamic(() => load().catch((): ComponentType<P> => Again), { loading: () => null }) as ComponentType<P>;
  return function Later(props: P) {
    const [wanted, setWanted] = useState(false);
    const [want] = useState(() => () => setWanted(true));
    useLater(want);
    if (props.open && !wanted) setWanted(true);
    return wanted ? <Sheet {...props} /> : null;
  };
}

/** What a tab shows, in place of the usual rows until its code has come. The page fetches it ahead with useLater. `bare`: without a card, for what
 *  goes inside a sheet. `meanwhile`: something the size of what comes, where rows would make the page move. */
export function laterPanel<P extends object>(what: string, load: () => Promise<ComponentType<P>>, bare = false, meanwhile?: ReactNode): ComponentType<P> {
  const boxed = (x: ReactNode) => (bare ? <>{x}</> : <Card>{x}</Card>), waiting = meanwhile ?? boxed(<SkeletonRows rows={5} what={what} />);
  function Again(props: P) {
    const [Found, again] = useLoaded(load, true);
    const box = useRef<HTMLDivElement>(null);
    // The button that was pressed goes away, so the keyboard's place moves to what comes in its stead.
    const retry = () => { box.current?.focus({ preventScroll: true }); again(); };
    return <div ref={box} tabIndex={-1}>{Found ? <Found {...props} /> : Found === null ? boxed(<Lost onRetry={retry} />) : waiting}</div>;
  }
  return dynamic(() => load().catch((): ComponentType<P> => Again), { loading: () => waiting }) as ComponentType<P>;
}
