'use client';
// A page that exists only in the new look: says so in the classic one, with the way over.
import React from 'react';
import { useUiVersion } from '@/lib/uiStore';

export function NewLookOnly({ what }: { what: string }) {
  const [, setUi] = useUiVersion();
  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text2)', marginBottom: 14 }}>
        {what} is part of the new look. Switching keeps everything you have saved, and you can come back to this look at any time from Display settings.
      </p>
      <button className="btn-gold-main" onClick={() => setUi('next')}><span>Switch to the new look</span></button>
    </div>
  );
}
