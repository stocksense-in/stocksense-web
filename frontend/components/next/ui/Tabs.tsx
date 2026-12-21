'use client';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

/** Arrow keys, Home and End move between the options of a group and choose as they go. */
function onArrows<T extends string>(e: KeyboardEvent, ids: T[], current: T, choose: (id: T) => void) {
  const i = ids.indexOf(current);
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: ids.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  const n = (to + ids.length) % ids.length;
  choose(ids[n]);
  (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')[n]?.focus();
}

/** Tabs over one panel. Pair with <TabPanel>, giving both the same `name`. */
export function Tabs<T extends string>({ name, label, tabs, value, onChange }: {
  name: string; label: string; tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Keep the chosen tab in view on narrow screens, without moving the page.
  useEffect(() => {
    const box = list.current, el = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !el) return;
    const left = el.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + el.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: left - 40 });
  }, [value]);
  return (
    <div ref={list} role="tablist" aria-label={label} className="nx-tabs" onKeyDown={e => onArrows(e, tabs.map(t => t.id), value, onChange)}>
      {tabs.map(t => (
        <button key={t.id} type="button" role="tab" id={`${name}-tab-${t.id}`} aria-controls={`${name}-panel`} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ name, value, children }: { name: string; value: string; children: ReactNode }) {
  return <div role="tabpanel" id={`${name}-panel`} aria-labelledby={`${name}-tab-${value}`}>{children}</div>;
}

/** Two to five short, exclusive choices: a range, a view, a theme. */
export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: ReactNode; name?: string }[]; value: T; onChange: (id: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="nx-seg" onKeyDown={e => onArrows(e, options.map(o => o.id), value, onChange)}>
      {options.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} aria-label={o.name} tabIndex={o.id === value ? 0 : -1} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}
