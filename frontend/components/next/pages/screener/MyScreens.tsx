'use client';
import { useState } from 'react';
import { filterChips, fromQuery, MAX_NAME, MAX_SCREENS, type SavedScreen } from '@/lib/screens';
import { useScreens } from '@/lib/screensStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input } from '../../ui/Field';
import { EmptyState } from '../../ui/State';
import { toast } from '../../ui/Toast';

/** The saved screens: open, rename or delete one, in words. */
export function MyScreens({ open, onClose, onOpen, current, sectorLabel }: {
  open: boolean; onClose: () => void; onOpen: (query: string) => void; current: string; sectorLabel: (code: string) => string;
}) {
  const { screens, add, rename, remove } = useScreens();
  const [editing, setEditing] = useState<{ from: string; to: string; error?: string } | null>(null);
  const [gone, setGone] = useState<SavedScreen | null>(null);
  const close = () => { setEditing(null); setGone(null); onClose(); };
  const commit = () => {
    if (!editing) return;
    const r = rename(editing.from, editing.to);
    setEditing(r.ok ? null : { ...editing, error: r.error });
  };
  const about = (s: SavedScreen) => filterChips(fromQuery(s.query).filters, sectorLabel).map(c => c.label).join(', ') || 'Every company';
  return (
    <Dialog kind="sheet" title="My screens" open={open} onClose={close}>
      <div role="status">{gone ? (
        <p className="nx-row nx-row-between sc-gone">Deleted “{gone.name}”. <Button size="sm" onClick={() => { add(gone.name, gone.query); setGone(null); }}>Undo</Button></p>
      ) : null}</div>
      {!screens.length ? <EmptyState icon="funnel" title="No saved screens">Choose some filters, then press Save above the list to keep them here.</EmptyState> : (
        <ul className="nx-list">
          {screens.map(s => (
            <li key={s.name} className="sc-saved">
              {editing?.from === s.name ? (
                <form className="nx-stack" style={{ '--nx-gap': 'var(--nx-3)' } as React.CSSProperties} onSubmit={e => { e.preventDefault(); commit(); }}>
                  <Input label="New name" autoFocus maxLength={MAX_NAME} value={editing.to} error={editing.error} onChange={e => setEditing({ from: s.name, to: e.target.value })} />
                  <div className="nx-row"><Button type="submit" size="sm" variant="primary">Rename</Button><Button size="sm" variant="quiet" onClick={() => setEditing(null)}>Cancel</Button></div>
                </form>
              ) : (
                <>
                  <h3>{s.name}</h3>
                  <p className="nx-item-sub">{about(s)}{s.query === current ? '. Showing now.' : ''}</p>
                  <div className="nx-row nx-wrap">
                    <Button size="sm" aria-label={`Open ${s.name}`} onClick={() => { close(); onOpen(s.query); }}>Open</Button>
                    <Button size="sm" variant="quiet" aria-label={`Rename ${s.name}`} onClick={() => setEditing({ from: s.name, to: s.name })}>Rename</Button>
                    <Button size="sm" variant="quiet" aria-label={`Delete ${s.name}`} onClick={() => { remove(s.name); setGone(s); }}>Delete</Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="nx-note">Kept in this browser. You can keep {MAX_SCREENS}.</p>
    </Dialog>
  );
}

/** Asks for a name, then keeps the current screen under it. */
export function SaveScreen({ open, onClose, query, suggested, onManage }: { open: boolean; onClose: () => void; query: string; suggested: string; onManage: () => void }) {
  const { screens, add } = useScreens();
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const value = name ?? suggested.slice(0, MAX_NAME);
  const taken = screens.some(s => s.name.toLowerCase() === value.trim().toLowerCase());
  const full = screens.length >= MAX_SCREENS && !taken;
  const close = () => { setName(null); setError(null); onClose(); };
  const save = () => {
    const r = add(value, query);
    if (!r.ok) return setError(r.error);
    close();
    toast(`Saved “${value.trim()}”`);
  };
  return (
    <Dialog title="Save this screen" open={open} onClose={close}
      foot={<>{full ? <Button onClick={() => { close(); onManage(); }}>My screens</Button> : null}<Button variant="primary" onClick={save}>{taken ? 'Replace' : 'Save'}</Button></>}>
      <form onSubmit={e => { e.preventDefault(); save(); }}>
        <Input label="Name this screen" autoFocus maxLength={MAX_NAME} value={value} onChange={e => { setName(e.target.value); setError(null); }}
          error={full ? `You’ve saved ${MAX_SCREENS} screens, the most we keep. Delete one to save another.` : error}
          hint={taken ? 'You have a screen with this name. Saving replaces it.' : 'Kept in this browser. It finds the companies that pass on the day you open it.'} />
      </form>
    </Dialog>
  );
}
