'use client';
import { lateNotice } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { Icon } from '../ui/Icon';

/** Which day the prices are from, when the site shows old ones on purpose. Nothing at all when they are current. */
export function LateNotice() {
  const late = useLate();
  return late ? <p className="nx-late" role="note"><Icon name="clock" size={18} /><span>{lateNotice(late)}</span></p> : null;
}
