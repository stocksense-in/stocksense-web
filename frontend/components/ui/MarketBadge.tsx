'use client';
// Top-bar badge: whether NSE is in its trading session, and when the prices on screen were taken.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { loadHolidays } from '@/lib/holidays';
import { marketStatus, parseTime } from '@/lib/market';
import { lateStatus } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';

const REFRESH_MS = 5 * 60_000;

// A clock that ticks once a minute; 0 on the server, so the badge appears only after hydration.
const minute = () => Math.floor(Date.now() / 60_000);
function subscribe(onTick: () => void) {
  const t = setInterval(onTick, 20_000);
  return () => clearInterval(t);
}

export function MarketBadge() {
  const now = useSyncExternalStore(subscribe, minute, () => 0);
  const [asOf, setAsOf] = useState<string | null>(null);
  const late = useLate();

  useEffect(() => {
    const ctl = new AbortController();
    const load = () => Promise.all([api.indices(ctl.signal), loadHolidays()]).then(([q]) => {
      if (ctl.signal.aborted || !q) return;
      const latest = q.map(x => x.updated_at).reduce<string | null>(
        (a, b) => ((parseTime(b)?.getTime() ?? 0) > (parseTime(a)?.getTime() ?? 0) ? b : a), null);
      setAsOf(latest);
    });
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, []);

  if (!now) return null;
  const s = late ? lateStatus(late) : marketStatus(new Date(now * 60_000), asOf);
  return (
    <>
      <div className={`live-badge${s.open ? '' : ' closed'}`} title={s.title}><div className="live-dot" />{s.label}</div>
      {s.prices && <div className="tb-date" title={s.title}>{s.prices}</div>}
    </>
  );
}
