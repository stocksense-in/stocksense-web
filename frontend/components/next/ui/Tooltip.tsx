'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

/** Keeps a floating box inside the window: nudged sideways, and above its anchor when there is no room below. */
function usePlacement(open: boolean) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const anchor = el.parentElement!.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, edge = 12;
    const vw = document.documentElement.clientWidth;
    const left = Math.max(edge, Math.min(vw - w - edge, anchor.left + anchor.width / 2 - w / 2));
    el.style.left = `${left - anchor.left}px`;
    if (anchor.bottom + h + 80 > window.innerHeight && anchor.top > h + 80) { el.style.bottom = 'calc(100% + 6px)'; el.style.top = 'auto'; }
    else { el.style.top = 'calc(100% + 6px)'; el.style.bottom = 'auto'; }
  }, [open]);
  return box;
}

/** A few words about a control, on hover and keyboard focus. Never the only place something is said. */
export function Tooltip({ text, children }: { text: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = usePlacement(open);
  return (
    <span className="nx-tip-anchor" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      {children}
      {open ? <span ref={box} role="tooltip" className="nx-tip">{text}</span> : null}
    </span>
  );
}

/** Explains a term where it is used: press (or tap) the "i" to read it, press anywhere or Escape to close. */
export function InfoTip({ term, children }: { term: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const box = usePlacement(open);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <span className="nx-tip-anchor" ref={root} onBlur={e => { if (!root.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" className="nx-infotip" aria-label={`What ${term} means`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}><Icon name="info" size={16} /></button>
      <span id={id} role="status">{open ? <span ref={box} className="nx-tip"><strong>{term}</strong>{children}</span> : null}</span>
    </span>
  );
}
