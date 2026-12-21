'use client';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * Places a floating box by its anchor: kept inside the window, above when there is no room below, and
 * fixed so a scrolling table never clips it. Scrolling closes it.
 */
function usePlacement(open: boolean, close: () => void) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const anchor = el.parentElement!.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, edge = 12;
    const vw = document.documentElement.clientWidth;
    const left = Math.max(edge, Math.min(vw - w - edge, anchor.left + anchor.width / 2 - w / 2));
    const above = anchor.bottom + h + 80 > window.innerHeight && anchor.top > h + 80;
    el.style.left = `${left}px`;
    el.style.top = `${above ? anchor.top - h - 6 : anchor.bottom + 6}px`;
  }, [open]);
  const shut = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    const anchor = box.current?.parentElement, top = anchor?.getBoundingClientRect().top ?? 0;
    const onScroll = () => { if (!anchor || Math.abs(anchor.getBoundingClientRect().top - top) > 4) shut(); };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', onScroll, { capture: true });
  }, [open]);
  return box;
}

/** A few words about a control, on hover and keyboard focus. Never the only place something is said. */
export function Tooltip({ text, children }: { text: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = usePlacement(open, () => setOpen(false));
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
  const box = usePlacement(open, () => setOpen(false));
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
