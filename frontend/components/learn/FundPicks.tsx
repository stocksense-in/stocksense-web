'use client';
// Real funds under one of the planner's kinds of fund, picked by the rules in lib/funds.ts.
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { fundHref } from '@/lib/addresses';
import { api, fmtRupees } from '@/lib/api';
import { dropOut, FUND_QUERIES, nextInLine, pickFunds, rule, type Fund, type FundQuery, type Pick } from '@/lib/funds';

// One request per kind of fund, shared by every goal card that shows it.
const cache = new Map<string, Promise<Fund[] | null>>();
function load(q: FundQuery): Promise<Fund[] | null> {
  const key = `${q.category}|${q.tracks ?? ''}`;
  if (!cache.has(key)) {
    const p = api.mfFunds({ category: q.category, tracks: q.tracks, sort: 'return_3y', order: 'desc', limit: 200 })
      .then(r => r?.funds ?? null);
    p.then(r => { if (r === null) cache.delete(key); }); // try again next time if the API was down
    cache.set(key, p);
  }
  return cache.get(key)!;
}

const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);

export function FundPicks({ kind }: { kind: string }) {
  const q = FUND_QUERIES[kind];
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<Pick[] | null | undefined>(undefined);

  useEffect(() => {
    if (!open || !q || picks !== undefined) return;
    let alive = true;
    load(q).then(f => { if (alive) setPicks(f ? pickFunds(f, q) : null); });
    return () => { alive = false; };
  }, [open, q, picks]);

  if (!q) return null;
  return (
    <div style={{ marginTop: 4 }}>
      <button className="btn-ghost" style={{ fontSize: 9, padding: '2px 8px' }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? 'Hide funds' : 'Funds that pass the checks'}
      </button>
      {open && (
        <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
          {picks === undefined && <div style={{ fontSize: 10, color: 'var(--cream-mute)' }}>Loading funds…</div>}
          {picks === null && <div style={{ fontSize: 10, color: 'var(--red)' }}>Fund data can&apos;t be reached right now.</div>}
          {picks?.length === 0 && <div style={{ fontSize: 10, color: 'var(--cream-mute)' }}>No fund of this kind has enough history yet.</div>}
          {picks?.map(({ fund: f, reason }, i) => (
            <div key={f.code} style={{ background: 'var(--s2)', borderRadius: 5, padding: '7px 10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 11 }}>
                <Link href={fundHref(f)} title="Open this fund: NAV chart and every figure explained" style={{ color: 'var(--cream)', fontWeight: 700, textDecoration: 'none' }}>{f.name}</Link>
                <span style={{ fontFamily: 'var(--f-mono)', color: 'var(--cream-dim)', fontSize: 10 }}>
                  1y {pct(f.return_1y)} · 3y {pct(f.return_3y)} · 5y {pct(f.return_5y)}
                </span>
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 2, lineHeight: 1.5 }}>
                {reason}. {f.age_years != null && `${Math.floor(f.age_years)} years old`}
                {f.min_investment != null && ` · from ${fmtRupees(f.min_investment, 0)}`}
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--cream-dim)', marginTop: 2, lineHeight: 1.5 }}>{dropOut(picks[i], q)}</div>
            </div>
          ))}
          {picks && picks.length > 0 && (
            <div style={{ fontSize: 9, color: 'var(--cream-mute)', lineHeight: 1.5 }}>
              {picks[0].next && <>{nextInLine(picks[0].next, q)} </>}
              How these were chosen: {rule(q)} Direct plans, growth option, returns after the fund&apos;s costs; costs
              themselves aren&apos;t listed yet. Past returns don&apos;t promise future ones, and this is not advice to buy.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
