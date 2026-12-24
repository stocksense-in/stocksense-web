'use client';
import { lateNotice } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';

/** Which day the prices are from, when the site shows old ones on purpose. Nothing at all when they are current. */
export function DelayedNote() {
  const late = useLate();
  return late ? <div className="nudge" role="note" style={{ marginBottom: 12 }}>{lateNotice(late)}</div> : null;
}
