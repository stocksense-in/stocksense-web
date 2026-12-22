'use client';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { Dialog } from '../ui/Dialog';

const OPEN = 'stocksense:search';
/** Opens the shell’s search from anywhere on a page. */
export const openSearch = () => window.dispatchEvent(new Event(OPEN));

/** Opens search with "/" or Ctrl/Cmd+K from anywhere that isn't a text field. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); open(); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN, open);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN, open); };
  }, [open]);
}

const load = () => import('./SearchBox');
const SearchBox = dynamic(() => load().then(m => m.SearchBox), { loading: () => <p className="nx-search-foot" role="status">Opening search…</p> });

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Fetched once the page has settled, so that it is there when someone presses the button.
  useEffect(() => {
    const t = setTimeout(load, 2500);
    return () => clearTimeout(t);
  }, []);
  return <Dialog open={open} onClose={onClose} title="Search" kind="search" hideTitle><SearchBox onClose={onClose} /></Dialog>;
}
