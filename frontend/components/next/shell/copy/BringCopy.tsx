'use client';
// Bringing in a copy made on another device. The file is read here and not sent; what is in it, and what would become of what is here, is
// shown before anything changes. Then all of it is put in place or none. Rules: lib/savedCopy.ts.
import { useId, useRef, useState, type FormEvent } from 'react';
import { PATHS } from '@/lib/nav';
import { canLock, unlock } from '@/lib/copyLock';
import { noteCopy } from '@/lib/copyStore';
import { type Copy, hasWork, type Here, type How, MAX_BYTES, openContents, openCopy, type Opened, planOf, type PlanRow, put, readHere, rowsOf } from '@/lib/savedCopy';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Facts } from '../../ui/Stat';
import './copy.css';

const look = (): Here | null => { try { return readHere(localStorage); } catch { return null; } };
/** As if another tab had saved it: every page that shows something saved listens for that. */
const tell = () => { window.dispatchEvent(new Event('storage')); };
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });

const FAILED = {
  full: 'This browser has no room left for it. Nothing was changed.',
  refused: 'This browser wouldn’t save it. It may be a private window, or a setting. Nothing was changed.',
  moved: 'Something here changed in another tab just now. What you see has been brought up to date: look it over, then try again.',
  stuck: 'The browser stopped saving halfway, and wouldn’t put everything back. Keep the file, close other tabs, and bring it in again.',
};

type Step = { is: 'pick' } | { is: 'locked'; file: Extract<Opened, { is: 'locked' }> } | { is: 'look'; copy: Copy } | { is: 'done'; before: Record<string, string | null> } | { is: 'undone' };

export function BringCopy({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} title="Bring a copy in"><Bring onClose={onClose} /></Dialog>;
}

function Bring({ onClose }: { onClose: () => void }) {
  const [here, setHere] = useState(look), [step, setStep] = useState<Step>({ is: 'pick' });
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [password, setPassword] = useState('');
  const top = useRef<HTMLDivElement>(null), id = useId();
  const go = (next: Step) => { setError(null); setStep(next); requestAnimationFrame(() => { top.current?.focus(); top.current?.scrollIntoView({ block: 'nearest' }); }); };
  const take = (o: Opened) => {
    if (o.is === 'no') setError(o.why);
    else if (o.is === 'copy') { setHere(look()); go({ is: 'look', copy: o.copy }); }
    else if (canLock()) { setPassword(''); go({ is: 'locked', file: o }); }
    else setError('This copy is locked with a password, and this browser can’t open those.');
  };
  const pick = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    if (!f || busy) return;
    setBusy(true); setError(null);
    try { take(openCopy(new Uint8Array(await f.slice(0, MAX_BYTES + 1).arrayBuffer()))); } catch { setError('This browser couldn’t open the file. Nothing here was changed.'); }
    setBusy(false);
    input.value = ''; // so that the same file can be chosen again
  };
  const open = async (e: FormEvent) => {
    e.preventDefault();
    if (step.is !== 'locked') return;
    setBusy(true); setError(null);
    const text = await unlock(step.file.locked, password);
    setBusy(false);
    if (text === null) setError('That password doesn’t open this file. If you’re sure of it, the file was damaged on the way.');
    else take(openContents(text, step.file.made));
  };

  if (!here) return <p>This browser refuses to keep anything for this site, so a copy can’t be brought in. It may be a private window, or a setting. Open StockSense in an ordinary window and try there.</p>;

  const wrong = error ? <p className="nx-error" id={`${id}-wrong`} role="alert"><Icon name="alert" size={16} />{error}</p> : null;
  return (
    <div ref={top} tabIndex={-1} className="nx-stack" style={{ outline: 'none' }}>
      {step.is === 'pick' ? (
        <>
          <p>Choose the file you saved on your other device. Its name starts with “stocksense-copy”. You’ll see what is in it before anything changes here.</p>
          <p className="kc-note"><Icon name="check" size={18} /><span>The file is read in your browser, and isn’t sent to us.</span></p>
          <div>
            <input type="file" id={id} className="nx-sr kc-file" accept=".txt,.json,text/plain,application/json" onChange={e => void pick(e.target)} aria-describedby={error ? `${id}-wrong` : undefined} aria-invalid={error ? true : undefined} />
            <label htmlFor={id} className="nx-btn nx-btn-primary" aria-disabled={busy}>{busy ? 'Reading…' : 'Choose the file'}</label>
          </div>
          {wrong}
        </>
      ) : step.is === 'locked' ? (
        <form className="nx-stack" onSubmit={e => void open(e)}>
          <p>This copy was made on {when(step.file.made)}, and is locked. Type the password you gave it.</p>
          <Input type="password" label="The file’s password" autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); setError(null); }} error={error} />
          <div className="kc-do"><Button type="submit" variant="primary" busy={busy} disabled={!password}>Open it</Button><Button variant="quiet" onClick={() => go({ is: 'pick' })}>Choose another file</Button></div>
        </form>
      ) : step.is === 'look' ? (
        <Look key={step.copy.made} copy={step.copy} here={here} wrong={wrong} back={() => go({ is: 'pick' })} onBring={how => {
          const r = put(localStorage, planOf(here, step.copy, how).writes, here.raw);
          if (r.ok) { noteCopy({ no: true }); tell(); go({ is: 'done', before: r.before }); return; } // they have the file, so need no reminder to make one
          setHere(look());
          setError(FAILED[r.why]);
        }} />
      ) : step.is === 'done' ? (
        <>
          <p className="kc-done" role="status">Your copy is in.</p>
          <p>Changed your mind? You can undo it until you close this.</p>
          {wrong}
          <div className="kc-do">
            {/* A fresh page, so that nothing typed on this one before is saved over it. */}
            <Button variant="primary" onClick={() => window.location.assign(PATHS.dashboard)}>Go to Home</Button>
            <Button onClick={() => { const r = put(localStorage, step.before, {}); tell(); if (r.ok) go({ is: 'undone' }); else setError(FAILED[r.why]); }}>Undo</Button>
          </div>
        </>
      ) : <><p className="kc-done" role="status">Undone. Everything here is as it was before.</p><div><Button onClick={onClose}>Close</Button></div></>}
    </div>
  );
}

function Look({ copy, here, wrong, back, onBring }: { copy: Copy; here: Here; wrong: React.ReactNode; back: () => void; onBring: (how: How) => void }) {
  const [how, setHow] = useState<How | null>(null), name = useId();
  const work = hasWork(here.values), way = work ? how : 'replace';
  const plan = way ? planOf(here, copy, way) : null, idle = !!plan && !Object.keys(plan.writes).length;
  const same = !Object.keys(planOf(here, copy, 'replace').writes).length;
  return (
    <>
      <p>This copy was made on {when(copy.made)}.</p>
      {same ? <><Facts items={rowsOf(copy.values).map(r => ({ label: r.label, value: r.says }))} /><p className="kc-done">All of this is here already, so there is nothing to bring in.</p></> : (
        <>
          {work ? (
            <fieldset className="kc-how">
              <legend>You have things saved here already. What should happen to them?</legend>
              <label><input type="radio" name={name} checked={how === 'both'} onChange={() => setHow('both')} /><span>Keep both<small>Adds what isn’t here yet. Where both have the same thing, the one here stays.</small></span></label>
              <label><input type="radio" name={name} checked={how === 'replace'} onChange={() => setHow('replace')} /><span>Replace what is here<small>Your goals, holdings, trades and lessons here are removed, and the copy’s take their place.</small></span></label>
            </fieldset>
          ) : null}
          {plan && work ? <Rows rows={plan.rows} /> : work ? <Rows rows={planOf(here, copy, 'replace').rows} open /> : <Facts items={rowsOf(copy.values).map(r => ({ label: r.label, value: r.says }))} />}
          {copy.partly.length ? <p className="kc-note" data-tone="alert"><Icon name="alert" size={18} /><span>This page doesn’t know some details in the copy and would leave them out. They are in: {copy.partly.join(', ')}. If StockSense has been open for a while, load the page again first.</span></p> : null}
          {here.unread.length ? <p className="kc-note" data-tone="alert"><Icon name="alert" size={18} /><span>Something saved here is damaged, and may be replaced: {here.unread.join(', ')}.</span></p> : null}
          {idle ? <p className="nx-note">This would change nothing: all that could be added is here already.</p> : null}
        </>
      )}
      {wrong}
      <div className="kc-do">
        {same ? null : <Button variant="primary" disabled={!way || idle} onClick={() => way && onBring(way)}>{!work ? 'Bring it in' : way === 'replace' ? 'Replace with the copy' : 'Add from the copy'}</Button>}
        <Button variant="quiet" onClick={back}>Choose another file</Button>
      </div>
    </>
  );
}

/** Each kind of thing: what would be here afterwards, and where it comes from. `open`: nothing was chosen yet. */
function Rows({ rows, open }: { rows: PlanRow[]; open?: boolean }) {
  return (
    <ul className="kc-rows">
      {rows.map(r => (
        <li key={r.label}>
          <div><span>{r.label}</span>{open ? null : <b data-gone={!r.after || undefined}>{r.after ?? 'Removed'}</b>}</div>
          <small>In the copy: {r.file ?? 'nothing'}. Here: {r.here ?? 'nothing'}.{r.note ? ` ${r.note}` : ''}</small>
        </li>
      ))}
    </ul>
  );
}
