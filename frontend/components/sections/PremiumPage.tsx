'use client';
// Stocks that fit the saved investment profile: the screener queried with the profile's rules
// (lib/profile.ts), best scores first, taking turns across the chosen sectors.
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Page } from '@/lib/types';
import { api, fmtNum, fmtRupees, type SectorOption, type StockOut } from '@/lib/api';
import { defaultProfile, HORIZONS, notes, pick, queries, RULES, sizing } from '@/lib/profile';
import { groupOf } from '@/lib/groups';
import { useProfile } from '@/lib/profileStore';
import { asShown } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { Pill } from '@/components/ui/Pill';
import { companyHref } from '@/lib/company';

const verdict = (score: number) => (score >= 65 ? 'Strong' : score >= 45 ? 'Fair' : 'Weak');

export function PremiumPage({ onNav }: { onNav: (p: Page) => void }) {
  const late = useLate();
  const router = useRouter();
  const { profile } = useProfile();
  const p = useMemo(() => profile ?? defaultProfile(), [profile]);
  const key = JSON.stringify(queries(p));
  const [rows, setRows] = useState<{ key: string; results: StockOut[]; failed: boolean } | null>(null);
  const [sectors, setSectors] = useState<SectorOption[]>([]);

  useEffect(() => {
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (!ctl.signal.aborted && s) setSectors(s); });
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(queries(p).map(q => api.screen(q, ctl.signal))).then(pages => {
      if (ctl.signal.aborted) return;
      setRows({ key, results: pages.flatMap(pg => pg?.results ?? []), failed: pages.every(pg => pg === null) });
    });
    return () => ctl.abort();
  }, [key, p]);

  const loading = rows?.key !== key;
  const { holdings, perStock } = sizing(p);
  const matches = rows && !loading ? pick(rows.results, p, Math.max(holdings, 8), { groupOf }) : [];
  const r = RULES[p.risk];
  const sectorNames = p.sectors.map(c => sectors.find(s => s.code === c)?.label ?? c);

  return (
    <div>
      <div className="card-gold" style={{ position: 'relative', overflow: 'hidden', marginBottom: 20, padding: '22px 24px', borderRadius: 8, border: '1px solid var(--border-bright)' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(90deg,transparent,rgba(201,168,76,0.28),transparent)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(201,168,76,0.1)', border: '1px solid rgba(201,168,76,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>★</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--f-mono)', fontSize: 9, fontWeight: 500, letterSpacing: '2.6px', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 5 }}>
              {profile ? 'Screened for your profile' : 'Screened for a sample profile'}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--cream)', letterSpacing: '-0.4px', marginBottom: 3, fontFamily: 'var(--f-display)' }}>
              {r.label}: {HORIZONS.find(h => h.id === p.horizon)?.label.toLowerCase()}, {sectorNames.length ? sectorNames.join(', ') : 'any sector'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--cream-dim)' }}>
              {fmtRupees(p.capital, 0)} across about <strong style={{ color: 'var(--gold)' }}>{holdings} stocks</strong>, {fmtRupees(perStock, 0)} each · scores update every evening
            </div>
          </div>
          <button className="btn-gold-main" onClick={() => onNav('profile')} style={{ flexShrink: 0 }}><span>{profile ? 'Edit profile →' : 'Set your profile →'}</span></button>
        </div>
      </div>

      {notes(p).map(n => <div key={n} className="nudge" style={{ marginBottom: 12 }}>{n}</div>)}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ width: 3, height: 16, background: 'var(--gold)', borderRadius: 2 }} />
        <span className="ct" style={{ marginBottom: 0 }}>Stocks that fit</span>
        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        {!loading && <span className="pill pill-gold">{matches.length} found</span>}
      </div>

      {loading && <div style={{ fontSize: 11, color: 'var(--cream-mute)', padding: '24px 0', textAlign: 'center' }}>Screening…</div>}
      {!loading && rows?.failed && <div className="nudge" style={{ color: 'var(--red)' }}>The screener can&apos;t be reached right now. Try again in a minute.</div>}
      {!loading && !rows?.failed && matches.length === 0 && (
        <div className="nudge">
          Nothing passes every check right now. Try more sectors, or a higher risk level, which lets in smaller companies and more debt.
        </div>
      )}

      {!loading && matches.length > 0 && matches.length < holdings && (
        <div className="nudge" style={{ marginBottom: 12 }}>
          Only {matches.length} of the {holdings} stocks this profile spreads across pass every check{late ? '' : ' today'}. Rather than
          loosen the checks, add sectors, or put the rest in a NIFTY 50 index fund until more qualify.
        </div>
      )}

      <div className="g2">
        {matches.map(({ stock: s, reasons, shares, removal }) => (
          <div key={s.symbol} className="niche-card" role="link" tabIndex={0}
            onClick={() => router.push(companyHref(s.symbol))}
            onKeyDown={e => { if (e.key === 'Enter') router.push(companyHref(s.symbol)); }}>
            <div className="risk-match" style={{ background: 'rgba(0,230,118,.10)', color: 'var(--green)', border: '1px solid rgba(0,230,118,.2)' }}>
              Score {s.score} · {verdict(s.score ?? 0)}
            </div>
            <div style={{ fontFamily: 'var(--f-mono)', fontSize: 9, fontWeight: 500, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 6 }}>
              {s.sector_label ?? s.sector} · {s.symbol}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8, paddingRight: 110, letterSpacing: '-0.4px', color: 'var(--cream)', lineHeight: 1.3, fontFamily: 'var(--f-display)' }}>{s.name ?? s.symbol}</div>
            <ul style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.7, marginBottom: 14, paddingLeft: 16 }}>
              {(reasons.length ? reasons : ['Passes every check for this profile']).map(x => <li key={x}>{x}</li>)}
            </ul>
            {removal.length > 0 && (
              <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6, marginTop: -8, marginBottom: 12 }}>
                Would drop out if {removal.slice(0, 2).map(x => asShown(late, x.rule)).join(', or if ')}.
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', paddingTop: 12, borderTop: '1px solid rgba(201,168,76,0.06)' }}>
              <Pill type="gold">{(s.market_cap ?? 0) >= 100_000 ? 'Large cap' : (s.market_cap ?? 0) >= 30_000 ? 'Mid cap' : 'Small cap'}</Pill>
              <span style={{ fontSize: 10, color: 'var(--cream-mute)', fontFamily: 'var(--f-mono)' }}>
                {shares > 0 ? `${fmtRupees(perStock, 0)} buys ${shares} share${shares === 1 ? '' : 's'} = ${fmtRupees(shares * (s.price ?? 0), 0)}` : `One share costs more than ${fmtRupees(perStock, 0)}`}
              </span>
              <span style={{ fontSize: 10, color: 'var(--cream-mute)', marginLeft: 'auto', fontFamily: 'var(--f-mono)', fontWeight: 500 }}>
                {fmtRupees(s.price)} · P/E {fmtNum(s.pe)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6, marginTop: 14 }}>
        These are the stocks that pass a set of checks on reported numbers, not recommendations. Any of them also
        drops out with a red-flag filing{r.noPledges ? ' or pledged promoter shares' : ''}. A high score says a
        company&apos;s recent figures look healthy; it doesn&apos;t say the share price will rise. Open each one and read
        the analysis before deciding, and try them first in Paper Trading if you like.
      </div>
    </div>
  );
}
