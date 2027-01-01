'use client';
// Once, for someone who would lose a lot with this browser: a word that a copy can be saved. It is there on one day, answered or not.
import { useEffect, useState } from 'react';
import { remind } from '@/lib/copyNote';
import { noteCopy, useCopyNote } from '@/lib/copyStore';
import { useGoals } from '@/lib/goalsStore';
import { useHoldings } from '@/lib/holdingsStore';
import { dayOf } from '@/lib/recall';
import { SaveCopy } from '../../shell/KeepCopy';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { toast } from '../../ui/Toast';
import '../recall.css';

export function CopyCard() {
  const note = useCopyNote(), goals = useGoals().state?.goals.length ?? 0, held = useHoldings().state?.holdings.length ?? 0;
  const [open, setOpen] = useState(false), [today] = useState(() => dayOf(new Date()));
  const show = !!note && remind(note, goals, held, today), first = show && !note.shown;
  useEffect(() => { if (first) noteCopy({ shown: today }); }, [first, today]);
  if (!show && !open) return null; // open: saving is what takes the card away, and the dialog is in it
  const no = () => {
    document.getElementById('content')?.focus({ preventScroll: true }); // the button is about to go
    noteCopy({ no: true });
    toast('You can save a copy at any time, in Settings.');
  };
  return (
    <Card className="rc-card" aria-labelledby="kc-title">
      <div>
        <h2 id="kc-title">Keep a copy of what you’ve entered</h2>
        <p>It is only in this browser. If you lose this device or clear the browser, it’s gone. A copy takes a few seconds.</p>
      </div>
      <div className="rc-do">
        <Button size="sm" onClick={() => setOpen(true)}>Save a copy</Button>
        <Button variant="quiet" size="sm" onClick={no}>No, thanks</Button>
      </div>
      <SaveCopy open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
