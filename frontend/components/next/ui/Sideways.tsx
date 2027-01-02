'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** What holds a table that may be wider than the screen. While it is, the arrow keys can move it: Tab stops here, and its name is read. */
export function Sideways({ label, className = 'nx-table-scroll', children }: { label: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWide(el.scrollWidth > el.clientWidth + 1));
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, []);
  return <div ref={box} className={className} {...(wide ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}>{children}</div>;
}
