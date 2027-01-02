'use client';
// The list of companies a pasted message is searched with, in the browser. The request is the same for everybody and says nothing about the message.
import { useCallback, useRef, useState } from 'react';
import { api, type ShareNames } from '@/lib/api';

export type Names = ShareNames | 'idle' | 'loading' | 'failed';

export function useShareNames(): { names: Names; load: () => void } {
  const [names, setNames] = useState<Names>('idle');
  const asked = useRef(false);
  const load = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    setNames('loading');
    api.shareNames().then(list => { asked.current = !!list; setNames(list ?? 'failed'); });
  }, []);
  return { names, load };
}
