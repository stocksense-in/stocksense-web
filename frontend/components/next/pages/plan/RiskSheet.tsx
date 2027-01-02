'use client';
import { useState } from 'react';
import { fromRisk, type Horizon, type Risk } from '@/lib/profileBook';
import { RULES } from '@/lib/profileRules';
import { useProfile } from '@/lib/profileStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Choice, RISK_CHOICES, RISK_QUESTION } from './basics';

/** Changes the profile's risk from a page that uses it. Applied when saved. */
export function RiskSheet({ open, onClose, horizon }: { open: boolean; onClose: () => void; /** For a first profile: the time this page is planning for. */ horizon: Horizon }) {
  const { profile, update } = useProfile();
  const [picked, setPicked] = useState<Risk | undefined>(undefined);
  const risk = picked ?? profile?.risk;
  const close = () => { setPicked(undefined); onClose(); };
  const save = () => { if (risk) update(profile ? { ...profile, risk } : fromRisk(risk, horizon)); close(); };
  return (
    <Dialog kind="sheet" open={open} onClose={close} title="How you’d feel about a fall" foot={<Button variant="primary" onClick={save} disabled={!risk}>Save</Button>}>
      <div className="nx-stack">
        <h3 id="risk-sheet-q">{RISK_QUESTION}</h3>
        <Choice labelledBy="risk-sheet-q" options={RISK_CHOICES} value={risk} onChange={setPicked} />
        <p className="nx-note">{risk ? `We call this “${RULES[risk].label}”. ` : ''}It sets how much of every plan goes into shares, here and on the other Plan pages.</p>
      </div>
    </Dialog>
  );
}
