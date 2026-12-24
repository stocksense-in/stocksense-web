'use client';
import { useId, useState } from 'react';
import { useSavingWorks } from '@/lib/browserStorage';
import { CHECKS, NOTE_MAX, type Saved } from '@/lib/firstOrder';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';

/** What to have done before real money goes in, ticked off and kept in this browser. */
export function Checks({ saved, update }: { saved: Saved; update: (change: (s: Saved) => Saved) => void }) {
  const id = useId();
  const saving = useSavingWorks();
  const done = saved.checks.length;
  const toggle = (c: string) => update(s => ({ ...s, checks: s.checks.includes(c) ? s.checks.filter(x => x !== c) : [...s.checks, c] }));
  return (
    <Card id="before-real" aria-labelledby={`${id}-title`}>
      <SectionHeader id={`${id}-title`} title="Before you do it for real" sub={saving ? 'Kept in this browser. Nothing is sent to us or a broker.' : 'Your browser isn’t saving, so ticks last until you leave.'}
        action={<span className="nx-note nx-num" role="status">{done} of {CHECKS.length} done</span>} />
      <ul className="fo-checks">
        {CHECKS.map(c => (
          <li key={c.id}>
            <input type="checkbox" id={`${id}-${c.id}`} checked={saved.checks.includes(c.id)} onChange={() => toggle(c.id)} aria-describedby={`${id}-${c.id}-how`} />
            <div>
              <label htmlFor={`${id}-${c.id}`}>{c.title}</label>
              <p id={`${id}-${c.id}-how`}>{c.how}</p>
              {c.link ? <p><a className="nx-text-link fo-out" href={c.link.url} target="_blank" rel="noopener noreferrer">{c.link.label}<Icon name="external" size={15} /><span className="nx-sr"> (opens a new tab)</span></a></p> : null}
              {c.id === 'written' ? (
                <div className="fo-reasons">
                  <Reason label="Why I’m buying" value={saved.why} onSave={why => update(s => ({ ...s, why }))} />
                  <Reason label="What would make me sell" value={saved.sell} onSave={sell => update(s => ({ ...s, sell }))} />
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** A few lines of text, saved as they are typed. */
function Reason({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="nx-field">
      <label className="nx-label" htmlFor={id}>{label}</label>
      <textarea id={id} rows={2} maxLength={NOTE_MAX} value={draft ?? value} onChange={e => { setDraft(e.target.value); onSave(e.target.value); }} onBlur={() => setDraft(null)} />
    </div>
  );
}
