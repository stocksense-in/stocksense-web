'use client';
import { useId, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { useWide } from './useWide';

/**
 * Folds away on phones and tablets what a wide screen has room for. The button says what is inside. For detail that is folded
 * everywhere, use Disclosure. `lazy`: what is inside fetches, so it isn't started until it is wanted.
 */
export function Fold({ label, less = 'Show less', lazy, children }: { label: string; less?: string; lazy?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(false);
  const wide = useWide(), id = useId();
  return (
    <div className="nx-fold" data-open={open || undefined}>
      <button type="button" className="nx-fold-btn" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setWanted(true); }}>{open ? less : label}<Icon name="chevron-down" size={18} /></button>
      <div id={id}>{!lazy || wide || wanted ? children : null}</div>
    </div>
  );
}
