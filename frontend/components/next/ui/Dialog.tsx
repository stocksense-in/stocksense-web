'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';

/**
 * A native modal dialog: the browser keeps focus inside, closes it on Escape and gives focus back.
 * `kind="sheet"` slides from the right on desktop and from the bottom on phones.
 */
export function Dialog({ open, onClose, title, kind = 'dialog', hideTitle, foot, children }: {
  open: boolean; onClose: () => void; title: string; kind?: 'dialog' | 'sheet' | 'search'; hideTitle?: boolean; foot?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      const root = document.documentElement;
      root.style.overflow = 'hidden'; // the page behind stays put
      return () => { root.style.overflow = ''; };
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={hideTitle ? undefined : id} aria-label={hideTitle ? title : undefined} className={`nx-dialog${kind === 'dialog' ? '' : kind === 'sheet' ? ' nx-sheet' : ' nx-dialog-search'}`}
      onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open ? (
        <>
          {hideTitle ? null : <div className="nx-dialog-head"><h2 id={id}>{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>}
          {hideTitle ? children : <div className="nx-dialog-body">{children}</div>}
          {foot ? <div className="nx-dialog-foot">{foot}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}
