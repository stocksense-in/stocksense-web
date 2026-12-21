'use client';
// Bottom of the sidebar: a pointer to the investment profile, and what this browser has saved.
// There are no accounts yet (M4.4), so the visitor is a guest.
import React from 'react';
import type { Page } from '@/lib/types';
import { fmtRupees } from '@/lib/api';
import { HORIZONS, RULES } from '@/lib/profile';
import { useUiVersion } from '@/lib/uiStore';
import { useProfile } from '@/lib/profileStore';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useWatchlist } from '@/lib/watchlist';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function SidebarFooter({ onNav }: { onNav: (p: Page) => void }) {
  const { profile } = useProfile();
  const { portfolio } = usePaperPortfolio();
  const { list } = useWatchlist();
  const [, setUi] = useUiVersion();

  const saved = [
    list.length ? count(list.length, 'watched stock') : '',
    portfolio?.positions.length ? count(portfolio.positions.length, 'paper holding') : '',
  ].filter(Boolean);

  return (
    <div className="sb-bottom">
      <div className="sb-promo">
        {profile ? (
          <>
            <div className="sb-promo-t">{RULES[profile.risk].label}</div>
            <div className="sb-promo-d">
              {fmtRupees(profile.capital, 0)} · {HORIZONS.find(h => h.id === profile.horizon)?.label} ·{' '}
              {profile.sectors.length ? count(profile.sectors.length, 'sector') : 'any sector'}
            </div>
            <button className="sb-promo-btn" onClick={() => onNav('premium')}>Stocks that fit →</button>
          </>
        ) : (
          <>
            <div className="sb-promo-t">Find stocks that fit you</div>
            <div className="sb-promo-d">Set your amount, horizon, risk and sectors, and every listed company is screened against them.</div>
            <button className="sb-promo-btn" onClick={() => onNav('profile')}>Set up my profile →</button>
          </>
        )}
      </div>
      <div className="sb-user" title="Accounts aren't open yet. Your watchlist, paper portfolio and profile are kept in this browser only.">
        <div className="sb-av">G</div>
        <div>
          <div className="sb-un">Guest</div>
          <div className="sb-us">{saved.length ? saved.join(' · ') : 'Saved in this browser'}</div>
        </div>
        <button className="btn-ghost" onClick={() => setUi('next')} title="Switch to the new design. You can come back from its display settings." style={{ marginLeft: 'auto', padding: '4px 8px', fontSize: 10 }}>New look</button>
      </div>
    </div>
  );
}
