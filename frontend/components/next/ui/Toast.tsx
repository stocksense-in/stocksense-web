'use client';
import { useEffect, useState } from 'react';

interface ToastItem { id: number; text: string; lang?: string; action?: { label: string; run: () => void } }
const EVENT = 'stocksense:toast';
let seq = 0;

/** Confirms something just done ("Added to your watchlist"), with an optional undo. Errors belong on the page. */
export function toast(text: string, action?: ToastItem['action'], lang?: string) {
  window.dispatchEvent(new CustomEvent<ToastItem>(EVENT, { detail: { id: ++seq, text, action, lang } }));
}

/** Rendered once by the shell. */
export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const add = (e: Event) => {
      const t = (e as CustomEvent<ToastItem>).detail;
      setItems(xs => [...xs.slice(-1), t]);
      timers.add(setTimeout(() => setItems(xs => xs.filter(x => x.id !== t.id)), t.action ? 8000 : 4000));
    };
    window.addEventListener(EVENT, add);
    return () => { window.removeEventListener(EVENT, add); timers.forEach(clearTimeout); };
  }, []);
  return (
    <div className="nx-toasts" role="status" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className="nx-toast" style={{ paddingRight: t.action ? undefined : 16 }}>
          <span lang={t.lang}>{t.text}</span>
          {t.action ? <button type="button" onClick={() => { t.action?.run(); setItems(xs => xs.filter(x => x.id !== t.id)); }}>{t.action.label}</button> : null}
        </div>
      ))}
    </div>
  );
}
