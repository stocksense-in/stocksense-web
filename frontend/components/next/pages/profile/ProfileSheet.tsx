'use client';
import { useState } from 'react';
import { confirmed, defaultProfile, type Profile } from '@/lib/profileBook';
import { useProfile } from '@/lib/profileStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { toast } from '../../ui/Toast';
import { ProfileForm } from './ProfileForm';

function Body({ start, sectors, onSave, onClose }: { start: Profile; sectors?: boolean; onSave: (p: Profile) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(start);
  return (
    <div className="nx-stack pf-sheet">
      <ProfileForm value={draft} onChange={patch => setDraft(d => ({ ...d, ...patch }))} sectors={sectors} />
      <div className="nx-row pf-sheet-do"><Button variant="primary" onClick={() => onSave(draft)}>Save</Button><Button onClick={onClose}>Cancel</Button></div>
    </div>
  );
}

/** The profile's form behind a "Change" link on any page. The page behind updates when it is saved, not before. */
export function ProfileSheet({ open, onClose, sectors }: { open: boolean; onClose: () => void; /** Also ask for sectors, for pages that use them. */ sectors?: boolean }) {
  const { profile, update } = useProfile();
  return (
    <Dialog open={open} onClose={onClose} kind="sheet" title="My profile">
      <Body start={profile ?? defaultProfile()} sectors={sectors} onClose={onClose} onSave={p => { update(confirmed(p)); onClose(); toast('Profile saved'); }} />
    </Dialog>
  );
}
