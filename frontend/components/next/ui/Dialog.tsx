'use client';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';
import { Toaster } from './Toast';

/**
 * A native modal dialog: the browser keeps focus inside, closes it on Escape and gives focus back.
 * `kind="sheet"` slides from the right on desktop and from the bottom on phones. `words`: there is nothing in it to press, so
 * the text itself takes the Tab key, and the arrow keys can scroll it.
 */
export function Dialog({ open, onClose, title, kind = 'dialog', hideTitle, words, foot, children }: {
  open: boolean; onClose: () => void; title: string; kind?: 'dialog' | 'sheet' | 'search'; hideTitle?: boolean; words?: boolean; foot?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // A layout effect, because its clean-up runs while the dialog is still in the page. Some callers take it away instead of
  // passing `open={false}`, and a dialog that is gone can't give focus back.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    if (!d.open) d.showModal();
    const root = document.documentElement;
    root.style.overflow = 'hidden'; // the page behind stays put
    return () => { root.style.overflow = ''; if (d.open) d.close(); };
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={hideTitle ? undefined : id} aria-label={hideTitle ? title : undefined} className={`nx-dialog${kind === 'dialog' ? '' : kind === 'sheet' ? ' nx-sheet' : ' nx-dialog-search'}`}
      onClose={() => { if (!ref.current?.open) onClose(); /* open: React ran the effect twice, as it does in development */ }} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {open ? (
        <>
          {hideTitle ? null : <div className="nx-dialog-head"><h2 id={id}>{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>}
          {hideTitle ? children : <div className="nx-dialog-body" {...(words && { tabIndex: 0, role: 'group', 'aria-labelledby': id })}>{children}</div>}
          {foot ? <div className="nx-dialog-foot">{foot}</div> : null}
          <Toaster />
        </>
      ) : null}
    </dialog>
  );
}
