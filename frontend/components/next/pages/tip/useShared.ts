'use client';
// A message shared from another app: the service worker brought the browser here and holds the text until this asks for it (lib/shared.ts).
import { useEffect, useEffectEvent, useState } from 'react';
import { takeShared } from '@/lib/offlineStore';
import { NOT_SHARED, SHARED, sharedText, TIP_PATH } from '@/lib/shared';

/** Hands the shared text over. Returns what went wrong: `lost` inside the browser, or `unread` by our server, which had no worker in front of it. */
export function useShared(onText: (text: string) => void): 'lost' | 'unread' | null {
  const [wrong, setWrong] = useState<'lost' | 'unread' | null>(null);
  const hand = useEffectEvent(onText);
  useEffect(() => {
    const at = TIP_PATH + window.location.hash;
    if (at !== SHARED && at !== NOT_SHARED) return;
    window.history.replaceState(null, '', TIP_PATH); // so that loading the page again doesn't ask for a message that is gone
    takeShared().then(parts => { const text = at === SHARED ? sharedText(parts) : ''; if (text) hand(text); else setWrong(at === SHARED ? 'lost' : 'unread'); });
  }, []);
  return wrong;
}
