'use client';
import { useEffect, useState } from 'react';
import { api, type SectorOption } from '@/lib/api';
import { MAX_SECTORS } from '@/lib/profileBook';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { ErrorState, SkeletonRows } from '../../ui/State';

/** The optional question: up to five sectors to look in, chosen from a searchable list. */
export function SectorPicker({ chosen, onChange }: { chosen: string[]; onChange: (codes: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [list, setList] = useState<SectorOption[] | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  // Only fetched when it is needed: to name the sectors chosen earlier, or to choose some.
  const wanted = open || chosen.length > 0;

  useEffect(() => {
    if (!wanted) return;
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (!ctl.signal.aborted) setList(s); });
    return () => ctl.abort();
  }, [wanted, attempt]);

  const name = (code: string) => list?.find(s => s.code === code)?.label ?? code.toUpperCase();
  const shown = (list ?? []).filter(s => s.label.toLowerCase().includes(q.trim().toLowerCase()));
  const full = chosen.length >= MAX_SECTORS;
  const toggle = (code: string) => {
    if (chosen.includes(code)) onChange(chosen.filter(c => c !== code));
    else if (!full) onChange([...chosen, code]);
  };

  return (
    <div className="pf-sectors">
      <div className="nx-row nx-row-between">
        <p><span className="nx-label">Any sectors you prefer?</span><small>{chosen.length ? `${chosen.length} of ${MAX_SECTORS} chosen` : 'Optional. We look in all of them.'}</small></p>
        <Button size="sm" onClick={() => { setQ(''); setOpen(true); }}>{chosen.length ? 'Change' : 'Choose'}</Button>
      </div>
      {chosen.length ? (
        <ul>
          {chosen.map(c => (
            <li key={c}><button type="button" className="nx-chip" aria-label={`Remove ${name(c)}`} onClick={() => toggle(c)}>{name(c)}<Icon name="close" size={16} /></button></li>
          ))}
        </ul>
      ) : null}

      <Dialog open={open} onClose={() => setOpen(false)} kind="sheet" title="Sectors you prefer" foot={<Button variant="primary" onClick={() => setOpen(false)}>Done</Button>}>
        {list === undefined ? <SkeletonRows rows={6} what="sectors" /> : list === null ? (
          <ErrorState title="We couldn’t load the sectors." onRetry={() => { setList(undefined); setAttempt(a => a + 1); }}>
            {chosen.length ? 'The ones you chose are kept.' : 'We’ll look in all of them.'}
          </ErrorState>
        ) : (
          <div className="nx-stack pf-sheet">
            <Input label="Search sectors" hideLabel type="search" icon="search" placeholder="Search sectors" value={q} onChange={e => setQ(e.target.value)} />
            <p className="nx-hint" role="status">
              {full ? `You’ve picked ${MAX_SECTORS}, the most we use. Remove one first.` : q.trim() ? `${shown.length} ${shown.length === 1 ? 'sector matches' : 'sectors match'}` : `Pick up to ${MAX_SECTORS}, or none to look in all.`}
            </p>
            <ul className="nx-list">
              {shown.map(s => {
                const on = chosen.includes(s.code);
                return (
                  <li key={s.code}>
                    <label data-off={(full && !on) || undefined}>
                      <input type="checkbox" checked={on} disabled={full && !on} onChange={() => toggle(s.code)} />
                      <span>{s.label}</span>
                      <small>{s.stocks.toLocaleString('en-IN')} companies</small>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Dialog>
    </div>
  );
}
