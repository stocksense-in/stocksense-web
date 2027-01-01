'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { Toaster } from './Toast';

/** What a dialog shows between its title and its buttons. With nothing in it to press, or `words`, the text itself takes the Tab key while
 *  it is longer than the screen, so that the arrow keys can scroll it. */
function Body({ id, words, children }: { id: string; words?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setLong(el.scrollHeight > el.clientHeight + 1 && !el.querySelector('a[href], button, input, select, textarea, summary, [tabindex="0"]'));
    const sizes = new ResizeObserver(look), changes = new MutationObserver(look);
    sizes.observe(el);
    changes.observe(el, { childList: true, subtree: true });
    return () => { sizes.disconnect(); changes.disconnect(); };
  }, []);
  return <div ref={box} className="nx-dialog-body" {...((words || long) && { tabIndex: 0, role: 'group', 'aria-labelledby': id })}>{children}</div>;
}

/**
 * A native modal dialog: the browser keeps focus inside, closes it on Escape and gives focus back.
 * `kind="sheet"` slides from the right on desktop and from the bottom on phones. `words`: there is nothing in it to press.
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
          {hideTitle ? children : <Body id={id} words={words}>{children}</Body>}
          {foot ? <div className="nx-dialog-foot">{foot}</div> : null}
          <Toaster />
        </>
      ) : null}
    </dialog>
  );
}
