'use client';
// A search box with a list under it: type, then arrow keys and Enter, or tap.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Input } from '../../ui/Field';

export function Picker<T>({ label, placeholder, hint, error, min, load, name, row, picked, onPick }: {
  label: string; placeholder: string; hint?: string; error?: string | null; min: number;
  /** Null when the search itself didn't work. */
  load: (words: string, signal: AbortSignal) => Promise<T[] | null>;
  name: (x: T) => string; row: (x: T) => ReactNode; picked: T | null; onPick: (x: T | null) => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ words: string; items: T[] | null } | null>(null);
  const [hi, setHi] = useState(0);
  const words = text.trim();
  const looking = !picked && words.length >= min;

  useEffect(() => {
    if (!looking) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      load(words, ctl.signal).then(items => { if (!ctl.signal.aborted) { setFound({ words, items }); setHi(0); } });
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [looking, words, load]);

  const items = looking ? found?.items ?? [] : [];
  const open = items.length > 0;
  const done = looking && found?.words === words;
  const pick = (x: T) => { onPick(x); setText(name(x)); setFound(null); };
  const note = done && found?.items === null ? 'Search isn’t answering right now. Try again in a moment.' : done && !open ? `Nothing matches “${words}”.` : null;

  return (
    <div className="cu-picker">
      <Input label={label} placeholder={placeholder} hint={note ?? hint} error={error} icon="search" value={picked ? name(picked) : text}
        role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={open ? `${id}-${hi}` : undefined} spellCheck={false}
        onChange={e => { setText(e.target.value); if (picked) onPick(null); }}
        onKeyDown={e => {
          if (!open) return;
          const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (step) {
            e.preventDefault();
            const n = (hi + step + items.length) % items.length;
            setHi(n);
            document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: 'nearest' });
          } else if (e.key === 'Enter') { e.preventDefault(); pick(items[hi]); }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(''); setFound(null); }
        }} />
      <p role="status" className="nx-sr">{done && !picked ? note ?? `${items.length} found. Use the arrow keys, then Enter.` : ''}</p>
      <div role="listbox" id={id} aria-label={label} className="cu-options" hidden={!open}>
        {items.map((x, i) => (
          <div key={i} id={`${id}-${i}`} role="option" aria-selected={i === hi} onPointerMove={() => setHi(i)} onClick={() => pick(x)}>{row(x)}</div>
        ))}
      </div>
    </div>
  );
}
