'use client';
import { useState } from 'react';
import { useCopyNote } from '@/lib/copyStore';
import { Button } from '../ui/Button';
import { laterSheet } from '../ui/later';

export const SaveCopy = laterSheet(() => import('./copy/SaveCopy').then(m => m.SaveCopy));
export const BringCopy = laterSheet(() => import('./copy/BringCopy').then(m => m.BringCopy));

/** A file of everything this browser keeps, to hold on to or to open on another device. */
export function KeepCopy() {
  const [open, setOpen] = useState<'save' | 'bring' | null>(null);
  const note = useCopyNote(), close = () => setOpen(null);
  return (
    // Escape closes the dialog alone, and not the menu it was opened from.
    <div className="nx-field" onKeyDown={e => { if (open && e.key === 'Escape') e.stopPropagation(); }}>
      <span className="nx-label">A copy for another device</span>
      <p className="nx-hint">What you save stays only in this browser. If you lose the device or clear the browser, it’s gone. A copy is a file you keep yourself.{note?.made ? ` You last saved one on ${new Date(note.made).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}</p>
      <div className="nx-row" style={{ flexWrap: 'wrap' }}><Button size="sm" onClick={() => setOpen('save')}>Save a copy</Button><Button size="sm" onClick={() => setOpen('bring')}>Bring a copy in</Button></div>
      <SaveCopy open={open === 'save'} onClose={close} />
      <BringCopy open={open === 'bring'} onClose={close} />
    </div>
  );
}
