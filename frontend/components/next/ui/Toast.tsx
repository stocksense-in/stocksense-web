'use client';
import { useEffect, useRef, useState } from 'react';
import { byKeyboard } from './KeepFocus';

interface ToastItem { id: number; text: string; lang?: string; action?: { label: string; run: () => void } }
const EVENT = 'stocksense:toast';
let seq = 0;

/** Confirms something just done ("Added to your watchlist"), with an optional undo. Errors belong on the page. */
export function toast(text: string, action?: ToastItem['action'], lang?: string) {
  send({ id: ++seq, text, action, lang });
}
// A moment later: a sheet that closes with the press is then gone, and the words show on the page and not in it.
const send = (detail: ToastItem) => { setTimeout(() => window.dispatchEvent(new CustomEvent<ToastItem>(EVENT, { detail }))); };

/** With the keys it takes a while to get to "Undo". */
const staysFor = (t: ToastItem) => (!t.action ? 5000 : byKeyboard() ? 60_000 : 12_000);

/** Rendered by the shell, and by every open dialog: what is behind a dialog can't be seen, pressed or read out. Only the one in front shows it. */
export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const box = useRef<HTMLDivElement>(null), now = useRef<ToastItem[]>([]);
  useEffect(() => { now.current = items; }, [items]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const drop = (id: number) => setItems(xs => xs.filter(x => x.id !== id));
    const mine = () => ([...document.querySelectorAll('dialog[open]')].at(-1) ?? null) === (box.current?.closest('dialog') ?? null);
    const add = (e: Event) => {
      const t = (e as CustomEvent<ToastItem>).detail;
      if (!mine()) return;
      setItems(xs => [...xs.filter(x => x.id !== t.id).slice(-1), t]);
      const later = (ms: number) => timers.add(setTimeout(() => { if (box.current?.matches(':hover, :focus-within')) later(3000); else drop(t.id); }, ms));
      later(staysFor(t));
    };
    window.addEventListener(EVENT, add);
    return () => { window.removeEventListener(EVENT, add); timers.forEach(clearTimeout); if (now.current.length) { now.current.forEach(send); now.current = []; } };
  }, []);
  return (
    // Each is read out as it comes, and not together with the one before it.
    <div ref={box} className="nx-toasts" role="status" aria-live="polite" aria-atomic="false">
      {items.map(t => (
        <div key={t.id} className="nx-toast" style={{ paddingRight: t.action ? undefined : 16 }}>
          <span lang={t.lang}>{t.text}</span>
          {t.action ? <button type="button" onClick={() => { t.action?.run(); setItems(xs => xs.filter(x => x.id !== t.id)); }}>{t.action.label}</button> : null}
        </div>
      ))}
    </div>
  );
}
