'use client';
import { useState } from 'react';
import { forgetKept } from '@/components/OfflineWorker';
import { deleteSaved } from '@/lib/savedHere';
import { Button } from '../ui/Button';

/** Everything the site keeps, gone in one go: there is no account to close, and some of it has no page to delete it on. */
export function DeleteSaved() {
  const [asking, setAsking] = useState(false);
  const go = async () => {
    try { deleteSaved(localStorage); } catch { /* storage is blocked, so nothing was kept */ }
    await forgetKept();
    window.location.replace('/'); // a fresh page: this one still remembers
  };
  return (
    <div className="nx-field">
      <span className="nx-label">Saved in this browser</span>
      {asking ? (
        <div className="nx-stack" role="group" aria-label="Delete everything saved here?">
          <p><strong>Delete your goals, holdings, practice trades, lessons and settings?</strong> We have no copy. Unless you saved one yourself, this can’t be undone.</p>
          <div className="nx-row"><Button variant="primary" onClick={go}>Delete everything</Button><Button autoFocus onClick={() => setAsking(false)}>Keep</Button></div>
        </div>
      ) : (
        <>
          <p className="nx-hint">Your goals, holdings, practice trades, lessons and settings are kept only here. On a shared computer, delete them when you finish.</p>
          <div><Button size="sm" onClick={() => setAsking(true)}>Delete everything saved here</Button></div>
        </>
      )}
    </div>
  );
}
