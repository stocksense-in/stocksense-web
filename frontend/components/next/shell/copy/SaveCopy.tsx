'use client';
// Saving a copy of what this browser keeps, as a file. It is made here and given to the person: nothing of it is sent. Rules: lib/savedCopy.ts.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { canLock, lock, SHORTEST } from '@/lib/copyLock';
import { noteCopy } from '@/lib/copyStore';
import { contents, fileName, fileText, type Here, readHere, rowsOf } from '@/lib/savedCopy';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input, Switch } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Facts } from '../../ui/Stat';
import './copy.css';

/** What is kept, or null when the browser refuses to say. */
const look = (): Here | null => { try { return readHere(localStorage); } catch { return null; } };
const canShare = () => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] }); } catch { return false; } };

function download(file: File) {
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // some phones ask where to put it first
}

export function SaveCopy({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} title="Save a copy"><Save /></Dialog>;
}

function Save() {
  const [here] = useState(look), [share] = useState(canShare);
  const [locking, setLocking] = useState(false), [password, setPassword] = useState(''), [again, setAgain] = useState('');
  const [error, setError] = useState<{ says: string; at?: 'first' | 'again' } | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null);
  const ready = useRef<{ for: string; file: File } | null>(null), form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (error?.at) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [error]);

  if (!here) return <p>This browser refuses to keep anything for this site, so there is nothing to copy. It may be a private window, or a setting.</p>;
  const rows = rowsOf(here.values);
  const unread = here.unread.length ? <p className="kc-note" data-tone="alert"><Icon name="alert" size={18} /><span>Something saved here is damaged, and can’t go into the copy: {here.unread.join(', ')}.</span></p> : null;
  if (!rows.length) return <div className="nx-stack"><p>Nothing is saved in this browser yet. Once you add a goal, a holding or a practice trade, or finish a lesson, you can save a copy of it here.</p>{unread}</div>;

  const make = async (way: 'save' | 'share') => {
    setError(null); setSaid(null);
    if (locking && password.length < SHORTEST) { setError({ at: 'first', says: `Use at least ${SHORTEST} characters. A few words are easy to remember and hard to guess.` }); return; }
    if (locking && password !== again) { setError({ at: 'again', says: 'The two passwords aren’t the same. Type this one again.' }); return; }
    setBusy(true);
    const old = ready.current?.file;
    try {
      // Read again: the page behind this may have changed something.
      const { values } = readHere(localStorage), body = contents(values), key = locking ? `${password}\n${body}` : body, now = new Date();
      // Kept for a second press: a phone may refuse to share when locking the file took too long after the first.
      if (ready.current?.for !== key) ready.current = { for: key, file: new File([fileText(locking ? { locked: await lock(body, password) } : { saved: values }, now)], fileName(now), { type: 'text/plain' }) };
      const { file } = ready.current;
      if (way === 'share') await navigator.share({ files: [file], title: 'StockSense copy' }); else download(file);
      noteCopy({ made: now.toISOString() });
      setSaid(way === 'share' ? 'Shared. Check that it arrived before you delete anything here.' : `Your browser is saving ${file.name}. Check that it’s in your downloads before you delete anything here.`);
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'NotAllowedError' && ready.current?.file !== old) setSaid('The file is ready. Press Share once more.');
      else if (name !== 'AbortError') setError({ says: way === 'share' ? 'This device couldn’t share the file. Save it instead.' : 'This browser couldn’t make the file. Try again.' });
    }
    setBusy(false);
  };

  return (
    <form ref={form} className="nx-stack" onSubmit={(e: FormEvent) => { e.preventDefault(); void make('save'); }}>
      <p>A file with everything this browser keeps for you. Open it on another phone or computer, or here again if something is lost. It’s made in your browser, and isn’t sent to us.</p>
      <p><strong>To move to another phone:</strong> send this file to yourself. On that phone, open StockSense, not the file, and choose “Bring a copy in”. It’s on the front page and in Settings.</p>
      <Facts items={rows.map(r => ({ label: r.label, value: r.says }))} />
      {unread}
      <p className="kc-note"><Icon name="eye" size={18} /><span>{locking ? <><strong>Without the password nobody can open it, and we can’t either.</strong> If you forget it, this copy is lost.</>
        : <><strong>Anyone who opens this file can read it:</strong> your amounts, what you own and your notes. Keep it where only you can reach it, and don’t leave it on a shared computer.</>}</span></p>
      {canLock() ? <Switch label="Lock it with a password" checked={locking} onChange={v => { setLocking(v); setError(null); setSaid(null); }} /> : null}
      {locking ? (
        <>
          <Input type="password" label="A new password, only for this file" autoComplete="new-password" value={password} onChange={e => { setPassword(e.target.value); setError(null); }} hint="Never the one for your bank, broker or e-mail." error={error?.at === 'first' ? error.says : null} />
          <Input type="password" label="The same password again" autoComplete="new-password" value={again} onChange={e => { setAgain(e.target.value); setError(null); }} error={error?.at === 'again' ? error.says : null} />
        </>
      ) : null}
      {error && !error.at ? <p className="nx-error" role="alert"><Icon name="alert" size={16} />{error.says}</p> : null}
      <div className="kc-do">
        <Button type="submit" variant="primary" busy={busy}>Save the file</Button>
        {share ? <Button icon="share" disabled={busy} onClick={() => void make('share')}>Share</Button> : null}
      </div>
      <p role="status" className="kc-done">{said}</p>
    </form>
  );
}
