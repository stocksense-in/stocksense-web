'use client';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { inWords } from '@/lib/inr';
import { HORIZONS, notesByAnswer, RISK_ANSWERS, RISKS, type Profile } from '@/lib/profile';
import { RupeeInput } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Tabs';
import { SectorPicker } from './SectorPicker';
import '../profile.css';

const [LOW, HIGH, STEP, LEAP] = [10_000, 1_000_000, 5_000, 50_000];
const AMOUNT = 'How much do you have to invest?';
const TIME = 'How long can you leave it?';

function Note({ children }: { children: ReactNode }) {
  return <p className="pf-note"><Icon name="info" size={18} />{children}</p>;
}

/** The profile's questions, for the page and for the sheet other pages open. `sectors` adds the optional last one. */
export function ProfileForm({ value: p, onChange, sectors }: { value: Profile; onChange: (patch: Partial<Profile>) => void; sectors?: boolean }) {
  // Clearing the field to type again shouldn't save an empty amount; neither should tabbing through it.
  const [blank, setBlank] = useState(false);
  const setCapital = (v: number | null) => {
    setBlank(v === null || v <= 0);
    if (v !== null && v > 0 && v !== p.capital) onChange({ capital: v });
  };
  const onSliderKey = (e: KeyboardEvent) => {
    const by = e.key === 'PageUp' ? LEAP : e.key === 'PageDown' ? -LEAP : 0;
    if (!by) return;
    e.preventDefault();
    setCapital(Math.max(LOW, Math.min(HIGH, p.capital + by)));
  };
  // What an amount comes to is said by the page around the form, in the words of the plan (lib/shareMoney.ts).
  const notes = notesByAnswer(p).filter(n => n.answer === 'horizon');
  const at = Math.max(LOW, Math.min(HIGH, p.capital));

  return (
    <div className="pf-form">
      <div>
        <RupeeInput label={AMOUNT} value={p.capital} onChange={setCapital} min={1}
          hint={blank ? 'Type an amount above zero.' : `${inWords(p.capital) ? `₹${inWords(p.capital)}. ` : ''}Leave out your emergency fund.`} />
        <input className="nx-slider pf-slider" type="range" aria-label={AMOUNT} aria-valuetext={`₹${p.capital.toLocaleString('en-IN')}`}
          min={LOW} max={HIGH} step={STEP} value={at} onChange={e => setCapital(Number(e.target.value))} onKeyDown={onSliderKey}
          style={{ '--nx-at': `${((at - LOW) / (HIGH - LOW)) * 100}%` } as React.CSSProperties} />
        <div className="pf-ends" aria-hidden="true"><span>₹10,000</span><span>₹10 lakh</span></div>
      </div>

      <div className="pf-time">
        <p className="nx-label" aria-hidden="true">{TIME}</p>
        <Segmented label={TIME} options={HORIZONS} value={p.horizon} onChange={horizon => onChange({ horizon })} />
        {notes.map(n => <Note key={n.text}>{n.text}</Note>)}
      </div>

      <fieldset className="pf-risk">
        <legend className="nx-label">If shares fell by a third, you’d</legend>
        {RISKS.map(r => (
          <label key={r}>
            <input type="radio" name="pf-risk" value={r} checked={p.risk === r} aria-describedby={`pf-risk-${r}`} onChange={() => onChange({ risk: r })} />
            <span>{RISK_ANSWERS[r].answer}<small id={`pf-risk-${r}`}>{RISK_ANSWERS[r].short}</small></span>
          </label>
        ))}
      </fieldset>

      {sectors ? <SectorPicker chosen={p.sectors} onChange={s => onChange({ sectors: s })} /> : null}
    </div>
  );
}
