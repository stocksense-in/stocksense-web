'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorState } from '../ui/State';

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
type Loaded = Awaited<ReturnType<typeof load>>;

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Null when it couldn't be had, as on a lesson read without a connection: only this box says so, and the page stays.
  const [box, setBox] = useState<Loaded | null | undefined>();
  const get = useCallback(() => { load().then(setBox, () => setBox(old => old ?? null)); }, []);
  // Fetched once the page has settled, so that it is there when someone presses the button.
  useEffect(() => {
    const t = setTimeout(get, 2500);
    return () => clearTimeout(t);
  }, [get]);
  useEffect(() => { if (open) get(); }, [open, get]);
  return (
    <Dialog open={open} onClose={onClose} title="Search" kind="search" hideTitle>
      {box ? <box.SearchBox onClose={onClose} /> : box === null ? (
        <div className="nx-dialog-body nx-stack">
          <ErrorState title="Search didn’t load" onRetry={() => { setBox(undefined); get(); }}>It needs a connection. The page you were on is still here.</ErrorState>
          <div><Button onClick={onClose}>Close</Button></div>
        </div>
      ) : <p className="nx-search-foot" role="status">Opening search…</p>}
    </Dialog>
  );
}
