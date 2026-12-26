'use client';
// Parts of a page that nobody sees when it opens: a sheet behind a button, a tab that isn't the first. Their code is left out of
// the page's first load and fetched once the page has settled, so it is there by the time somebody presses. Pressing sooner fetches it at once.
import dynamic from 'next/dynamic';
import { useEffect, useState, type ComponentType } from 'react';
import { Card } from './Card';
import { SkeletonRows } from './State';

const SETTLED_MS = 2500;

/** Runs once the page has had time to load what it opened with. */
export function useLater(run: () => void) {
  useEffect(() => {
    const t = setTimeout(run, SETTLED_MS);
    return () => clearTimeout(t);
  }, [run]);
}

/** A sheet that is always in its page, open or not. */
export function laterSheet<P extends { open: boolean }>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  // `loading` gives the sheet a boundary of its own. Without one the whole page would be hidden while the code comes, and lose its focus.
  const Sheet = dynamic(load, { loading: () => null }) as ComponentType<P>;
  return function Later(props: P) {
    const [wanted, setWanted] = useState(false);
    const [want] = useState(() => () => setWanted(true));
    useLater(want);
    if (props.open && !wanted) setWanted(true);
    return wanted ? <Sheet {...props} /> : null;
  };
}

/** What a tab shows, in place of the usual rows until its code has come. The page fetches it ahead with useLater. */
export function laterPanel<P extends object>(what: string, load: () => Promise<ComponentType<P>>): ComponentType<P> {
  return dynamic(load, { loading: () => <Card><SkeletonRows rows={5} what={what} /></Card> }) as ComponentType<P>;
}
