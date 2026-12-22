'use client';
import { useState } from 'react';
import type { SectorOption } from '@/lib/api';
import { HORIZONS, MAX_SECTORS, type Profile, RISKS, RULES } from '@/lib/profile';
import { Chip } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput } from '../../ui/Field';
import { Segmented } from '../../ui/Tabs';

/** The three questions behind the list. Nothing is saved until "Show companies". Give it a new key each time it opens. */
export function ProfileSheet({ open, start, sectors, onClose, onSave }: { open: boolean; start: Profile; sectors: SectorOption[] | null | undefined; onClose: () => void; onSave: (p: Profile) => void }) {
  const [p, setP] = useState(start);
  const [capital, setCapital] = useState<number | null>(start.capital);
  const [tried, setTried] = useState(false);
  const missing = capital === null || capital <= 0;
  const save = () => { if (missing) setTried(true); else onSave({ ...p, capital }); };
  const full = p.sectors.length >= MAX_SECTORS;
  const toggle = (code: string) => setP({ ...p, sectors: p.sectors.includes(code) ? p.sectors.filter(x => x !== code) : [...p.sectors, code] });
  return (
    <Dialog kind="sheet" title="Your profile" open={open} onClose={onClose} foot={<Button variant="primary" block onClick={save}>Show companies</Button>}>
      <div className="nx-stack pf-form">
        <RupeeInput label="How much could you put into shares?" value={capital} onChange={setCapital} error={tried && missing ? 'Type an amount, such as 50,000.' : undefined} />
        <div className="nx-field">
          <span className="nx-label">How long can you leave it?</span>
          <Segmented label="How long can you leave it?" value={p.horizon} onChange={horizon => setP({ ...p, horizon })} options={HORIZONS} />
        </div>
        <fieldset className="pf-risk">
          <legend className="nx-label">How much risk suits you?</legend>
          {RISKS.map(r => (
            <label key={r} data-on={p.risk === r || undefined}>
              <input type="radio" name="pf-risk" value={r} checked={p.risk === r} onChange={() => setP({ ...p, risk: r })} />
              <span><strong>{RULES[r].label}</strong><small>{RULES[r].desc}</small></span>
            </label>
          ))}
        </fieldset>
        <Disclosure summary={`Only some sectors${p.sectors.length ? ` (${p.sectors.length} chosen)` : ' (optional)'}`}>
          <p>Up to {MAX_SECTORS}. Choose none to look at every sector.</p>
          {sectors === null ? <p>The list of sectors didn’t load. Your other answers still work.</p> : (
            <div className="nx-row nx-wrap pf-sectors">
              {(sectors ?? []).map(s => <Chip key={s.code} pressed={p.sectors.includes(s.code)} disabled={full && !p.sectors.includes(s.code)} onClick={() => toggle(s.code)}>{s.label}</Chip>)}
            </div>
          )}
        </Disclosure>
        <p className="nx-note">Kept in this browser, and used by the other pages that ask about you.</p>
      </div>
    </Dialog>
  );
}
