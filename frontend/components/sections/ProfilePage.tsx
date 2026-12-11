'use client';
// The investment profile: amount, horizon, risk and sectors, saved in this browser. The Niche
// Stocks page screens for stocks that fit it; the rules are in lib/profile.ts.
import React, { useEffect, useState } from 'react';
import { Page } from '@/lib/types';
import { api, fmtRupees, type SectorOption } from '@/lib/api';
import { defaultProfile, HORIZONS, LENDERS, MAX_SECTORS, notes, RISKS, RULES, sizing, type Profile } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { StatRow } from '@/components/ui/StatRow';

const title = (s: string) => s[0].toUpperCase() + s.slice(1);

export function ProfilePage({ onNav }: { onNav: (p: Page) => void }) {
  const { profile, update, clear } = useProfile();
  const p = profile ?? defaultProfile();
  const set = (patch: Partial<Profile>) => update({ ...p, ...patch });
  const [sectors, setSectors] = useState<SectorOption[] | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (!ctl.signal.aborted) setSectors(s ?? []); });
    return () => ctl.abort();
  }, []);

  const r = RULES[p.risk];
  const { holdings, perStock } = sizing(p);
  const warnings = notes(p);
  const toggle = (code: string) => set({
    sectors: p.sectors.includes(code) ? p.sectors.filter(x => x !== code) : [...p.sectors, code].slice(-MAX_SECTORS),
  });
  const debtRule = r.maxDe == null ? 'Any'
    : p.sectors.length && p.sectors.every(s => LENDERS.has(s)) ? 'Not used for lenders' : `${r.maxDe} or less (not used for lenders)`;

  return (
    <div className="g2">
      <div>
        <div className="profile-step">
          <div className="ps-num">1</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, fontFamily: 'var(--f-body)' }}>Amount to invest</div>
          <div className="field-label">Money you could put into shares (₹)</div>
          <input type="range" className="range-input" style={{ width: '100%', margin: '10px 0 4px' }} aria-label="Amount to invest"
            min={10000} max={1000000} step={5000} value={Math.min(p.capital, 1_000_000)} onChange={e => set({ capital: Number(e.target.value) })} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--cream-mute)', marginBottom: 6 }}>
            <span>₹10K</span>
            <span style={{ color: 'var(--gold)', fontWeight: 500, fontFamily: 'var(--f-mono)' }}>{fmtRupees(p.capital, 0)}</span>
            <span>₹10L</span>
          </div>
        </div>

        <div className="profile-step">
          <div className="ps-num">2</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>How long you can leave it</div>
          <div className="seg-row">
            {HORIZONS.map(h => (
              <button key={h.id} className={`seg-btn${h.id === p.horizon ? ' active' : ''}`} onClick={() => set({ horizon: h.id })}>{h.label}</button>
            ))}
          </div>
        </div>

        <div className="profile-step">
          <div className="ps-num">3</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Risk you can live with</div>
          <div className="seg-row">
            {RISKS.map(k => (
              <button key={k} className={`seg-btn${k === p.risk ? ' active' : ''}`} onClick={() => set({ risk: k })}>{title(k)}</button>
            ))}
          </div>
          <div style={{ marginTop: 10, padding: '9px 12px', background: 'var(--s2)', borderRadius: 5, fontSize: 10, color: 'var(--cream-dim)', lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--cream)' }}>{r.label}.</strong> {r.desc}
          </div>
        </div>

        <div className="profile-step">
          <div className="ps-num">4</div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Sectors you like</div>
          <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginBottom: 10 }}>
            Up to {MAX_SECTORS}. Pick none to search every sector.
          </div>
          <div className="seg-row" style={{ flexWrap: 'wrap' }}>
            {sectors === null && <span style={{ fontSize: 10, color: 'var(--cream-mute)' }}>Loading sectors…</span>}
            {sectors?.length === 0 && <span style={{ fontSize: 10, color: 'var(--red)' }}>Sectors can&apos;t be loaded right now.</span>}
            {sectors?.map(s => (
              <button key={s.code} className={`seg-btn${p.sectors.includes(s.code) ? ' active' : ''}`} onClick={() => toggle(s.code)}
                title={`${s.stocks} listed companies`}>{s.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <div className="card card-gold" style={{ marginBottom: 10 }}>
          <div className="ct" style={{ color: 'var(--gold)' }}>Your approach</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 5, fontFamily: 'var(--f-display)' }}>{r.label}</div>
          <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.7, marginBottom: 14 }}>
            {HORIZONS.find(h => h.id === p.horizon)?.label} · {title(p.risk)} risk ·{' '}
            {p.sectors.length ? p.sectors.map(c => sectors?.find(s => s.code === c)?.label ?? c).join(', ') : 'any sector'}
          </div>
          <StatRow label="Stocks to hold" value={String(holdings)} valueStyle={{ color: 'var(--gold)' }} />
          <StatRow label="About this much in each" value={fmtRupees(perStock, 0)} valueStyle={{ color: 'var(--gold)' }} />
          <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 8, lineHeight: 1.6 }}>
            Equal amounts, each at least ₹10,000 so charges stay small. Spreading money out matters more than any single pick.
          </div>
        </div>

        {warnings.map(w => (
          <div key={w} className="nudge" style={{ marginBottom: 10 }}>{w}</div>
        ))}

        <div className="card" style={{ marginBottom: 10 }}>
          <div className="ct">What the screen checks</div>
          <StatRow label="Company size" value={r.minCap >= 100_000 ? 'Large (₹1 lakh crore+)' : `₹${r.minCap.toLocaleString('en-IN')} crore+`} />
          <StatRow label="StockSense score" value={`${r.minScore} or more`} />
          <StatRow label="Debt to equity" value={debtRule} />
          <StatRow label="Pledged promoter shares" value={r.noPledges ? 'None' : 'Allowed'} />
          <StatRow label="Red-flag filings (past year)" value="None" />
        </div>

        <button className="btn-gold-main" style={{ width: '100%', marginBottom: 8 }} onClick={() => onNav('premium')}><span>See stocks that fit →</span></button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 9, color: 'var(--cream-mute)' }}>
          <span>{profile ? 'Saved in this browser' : 'Change anything to save it in this browser'}</span>
          {profile && <button className="btn-ghost" style={{ fontSize: 9, padding: '2px 8px' }} onClick={clear}>Reset</button>}
        </div>
      </div>
    </div>
  );
}
