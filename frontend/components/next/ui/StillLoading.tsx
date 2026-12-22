'use client';
import { useEffect, useState } from 'react';

/** Appears once loading has taken five seconds, so a slow connection doesn't look like a broken page. */
export function StillLoading() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 5000); return () => clearTimeout(t); }, []);
  return late ? <span className="nx-note">Still loading…</span> : null;
}
