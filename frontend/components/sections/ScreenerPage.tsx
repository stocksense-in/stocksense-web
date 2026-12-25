'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ScreenPage, ScreenQuery, SectorOption } from '@/lib/api';
import { api, fmtCrore, fmtNum, fmtPct, stockScoreColor } from '@/lib/api';
import { queries, RULES } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { cleanName, EMPTY, type Filters, fromQuery, MAX_NAME, MAX_SCREENS, profileFilters, type Screen, type Sort, toQuery } from '@/lib/screens';
import { useScreens } from '@/lib/screensStore';
import { companyHref } from '@/lib/company';
import { dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';

const PAGE_SIZE = 25;

// Ready-made screens that teach a way of looking at companies, not a pick list.
const PRESETS: { label: string; hint: string; f: Partial<Filters> }[] = [
  { label: 'Quality', hint: 'High return on equity, little debt', f: { min_roe: '18', max_de: '0.5' } },
  { label: 'Value', hint: 'Low P/E with healthy returns', f: { max_pe: '15', min_roe: '12' } },
  { label: 'Strong fundamentals', hint: 'Score 65 or more', f: { min_score: '65' } },
  { label: 'Large caps', hint: 'Market cap above ₹1 lakh crore', f: { cap: 'large' } },
  { label: 'Insiders buying', hint: 'Promoters and directors buying their own shares', f: { insiders: 'buying', red_flags: 'none' } },
];

const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

// The address carries the screen (filters and sort), so a screen can be shared as a link.
export function ScreenerPage() {
  return <Suspense fallback={null}><Screener /></Suspense>;
}

const chip = {
  background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 5, padding: '4px 10px',
  cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, color: 'var(--cream-dim)',
} as const;
const iconBtn = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--cream-mute)', fontSize: 11, padding: '0 2px', fontFamily: 'inherit' } as const;

function Screener() {
  const late = useLate();
  const router = useRouter();
  const pathname = usePathname();
  const url = fromQuery(useSearchParams());
  const urlKey = toQuery(url);
  const { filters: applied, sort, order } = url;
  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [draft, setDraft] = useState<Filters>(url.filters);
  const [seenUrl, setSeenUrl] = useState(urlKey);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; data: ScreenPage | null } | null>(null);
  const { profile } = useProfile();
  const [profileNotes, setProfileNotes] = useState<string[]>([]);
  const { screens, add, rename, remove } = useScreens();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ from: string; to: string } | null>(null);
  const [message, setMessage] = useState('');

  // When the address changes (a shared link, back/forward), show the screen it names.
  // Adjusting state while rendering is React's recommended way to follow a changing input.
  if (urlKey !== seenUrl) {
    setSeenUrl(urlKey);
    setDraft(url.filters);
    setPage(1);
  }

  useEffect(() => {
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (s) setSectors(s); });
    return () => ctl.abort();
  }, []);

  const query: ScreenQuery = {
    sector: applied.sector || undefined,
    cap: applied.cap || undefined,
    min_score: num(applied.min_score),
    max_pe: num(applied.max_pe),
    min_roe: num(applied.min_roe),
    max_de: num(applied.max_de),
    insiders: applied.insiders || undefined,
    red_flags: applied.red_flags || undefined,
    funds: applied.funds || undefined,
    pledges: applied.pledges || undefined,
    sort, order, page, page_size: PAGE_SIZE,
  };
  const key = JSON.stringify(query);

  useEffect(() => {
    const ctl = new AbortController();
    const q = JSON.parse(key) as ScreenQuery;
    api.screen(q, ctl.signal).then(data => { if (!ctl.signal.aborted) setResult({ key, data }); });
    return () => ctl.abort();
  }, [key]);

  const loading = result?.key !== key;
  const data = result?.data ?? null;
  const offline = !loading && result !== null && data === null;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const go = (s: Screen) => {
    const q = toQuery(s);
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    setPage(1);
    setProfileNotes([]);
    setMessage('');
  };
  const run = (f: Filters = draft) => { setDraft(f); go({ filters: f, sort, order }); };
  const reset = () => run(EMPTY);
  const sortBy = (s: Sort) => {
    if (s !== sort) return go({ filters: applied, sort: s });
    const flip = order === 'asc' ? 'desc' : order === 'desc' ? 'asc' : (s === 'pe' || s === 'de' || s === 'name' ? 'desc' : 'asc');
    go({ filters: applied, sort, order: flip });
  };
  const applyProfile = () => {
    if (!profile) return;
    const p = profileFilters(profile, queries(profile), RULES[profile.risk]);
    run(p.filters);
    setProfileNotes(p.notes);
  };
  const openScreen = (query: string) => { const s = fromQuery(query); setDraft(s.filters); go(s); };
  const saveScreen = () => {
    const r = add(name, toQuery({ filters: draft, sort, order }));
    if (!r.ok) return setMessage(r.error);
    run();
    setName('');
    setMessage(`Saved “${cleanName(name)}”.`);
  };
  const commitRename = () => {
    if (!editing) return;
    const r = rename(editing.from, editing.to);
    setMessage(r.ok ? '' : r.error);
    if (r.ok) setEditing(null);
  };
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href)
      .then(() => setMessage('Link to this screen copied.'), () => setMessage('Copy the address bar to share this screen.'));
  };
  const sectorLabel = (code: string) => sectors.find(s => s.code === code)?.label ?? code;
  const arrow = (s: Sort) => (s !== sort ? '' : order === 'asc' ? ' ▲' : order === 'desc' ? ' ▼' : (s === 'pe' || s === 'de' || s === 'name' ? ' ▲' : ' ▼'));

  const field = (k: keyof Filters, label: string, placeholder: string, hint: string) => (
    <div>
      <div className="field-label">{label}</div>
      <input className="fi" inputMode="decimal" value={draft[k]} placeholder={placeholder} title={hint}
        onChange={e => setDraft(d => ({ ...d, [k]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && run()} />
    </div>
  );

  const th = (s: Sort | null, label: string, align: 'left' | 'right' | 'center' = 'right') => (
    <th style={{ textAlign: align, cursor: s ? 'pointer' : 'default', whiteSpace: 'nowrap' }} onClick={() => s && sortBy(s)}>
      {label}{s ? arrow(s) : ''}
    </th>
  );

  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ width: 3, height: 16, background: 'var(--gold)', borderRadius: 2 }} />
          <span className="ct" style={{ marginBottom: 0 }}>Filter universe · NSE</span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          {data && <span className="pill pill-gold">{data.total.toLocaleString('en-IN')} stocks</span>}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          {PRESETS.map(p => (
            <button key={p.label} title={p.hint} onClick={() => { const f = { ...EMPTY, ...p.f }; setDraft(f); run(f); }}
              style={{ background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 5, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
              <div style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>{p.label}</div>
              <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 2 }}>{p.hint}</div>
            </button>
          ))}
          {profile ? (
            <button onClick={applyProfile}
              title="Fill the filters from your investment profile: the same score, size, debt, red-flag and pledge rules as Niche Stocks"
              style={{ background: 'var(--s2)', border: '1px solid var(--gold)', borderRadius: 5, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
              <div style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>Use my profile</div>
              <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 2 }}>
                {RULES[profile.risk].label}{profile.sectors.length ? ` · ${sectorLabel(profile.sectors[0])}` : ''}
              </div>
            </button>
          ) : (
            <Link href="/profile" title="Set your risk level and sectors once, then screen for them here"
              style={{ border: '1px dashed var(--border)', borderRadius: 5, padding: '6px 12px', textDecoration: 'none', textAlign: 'left' }}>
              <div style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 600 }}>Use my profile</div>
              <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 2 }}>Set up an investment profile first ↗</div>
            </Link>
          )}
        </div>
        {profileNotes.length > 0 && (
          <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.7, marginTop: -6, marginBottom: 14 }}>
            {profileNotes.map(n => <div key={n}>{n}</div>)}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
          <span className="field-label" style={{ marginBottom: 0 }}>Saved screens</span>
          {screens.length === 0 && <span style={{ fontSize: 10, color: 'var(--cream-mute)' }}>None yet: set filters, name them and save.</span>}
          {screens.map(s => (
            editing?.from === s.name ? (
              <input key={s.name} className="fi" autoFocus maxLength={MAX_NAME} value={editing.to} aria-label={`Rename ${s.name}`}
                style={{ width: 160, padding: '4px 8px', fontSize: 11 }}
                onChange={e => setEditing({ from: s.name, to: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditing(null); }}
                onBlur={() => setEditing(null)} />
            ) : (
              <span key={s.name} style={{ ...chip, cursor: 'default', display: 'inline-flex', alignItems: 'center', gap: 6,
                borderColor: s.query === urlKey ? 'var(--gold)' : 'var(--border)' }}>
                <button style={{ ...iconBtn, color: s.query === urlKey ? 'var(--gold)' : 'var(--cream-dim)' }} title="Run this screen"
                  onClick={() => openScreen(s.query)}>{s.name}</button>
                <button style={iconBtn} title={`Rename ${s.name}`} aria-label={`Rename ${s.name}`}
                  onClick={() => { setEditing({ from: s.name, to: s.name }); setMessage(''); }}>✎</button>
                <button style={iconBtn} title={`Delete ${s.name}`} aria-label={`Delete ${s.name}`}
                  onClick={() => { remove(s.name); setMessage(`Deleted “${s.name}”.`); }}>×</button>
              </span>
            )
          ))}
          <input className="fi" value={name} maxLength={MAX_NAME} placeholder={screens.length >= MAX_SCREENS ? `${MAX_SCREENS} saved: delete one first` : 'Name this screen'}
            aria-label="Name for this screen" style={{ width: 170, padding: '4px 8px', fontSize: 11 }}
            onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveScreen()} />
          <button className="btn-ghost" onClick={saveScreen} title="Run the filters above and keep them under this name (in this browser)">Save</button>
          <button className="btn-ghost" onClick={copyLink} title="The address holds the filters, so the link opens this screen">Copy link</button>
          {message && <span style={{ fontSize: 10, color: 'var(--cream-mute)' }}>{message}</span>}
        </div>

        <div className="g3" style={{ marginBottom: 12 }}>
          <div>
            <div className="field-label">Sector</div>
            <select className="fi" value={draft.sector} onChange={e => setDraft(d => ({ ...d, sector: e.target.value }))}>
              <option value="">All sectors</option>
              {sectors.map(s => <option key={s.code} value={s.code}>{s.label} ({s.stocks})</option>)}
            </select>
          </div>
          <div>
            <div className="field-label">Market cap</div>
            <select className="fi" value={draft.cap} onChange={e => setDraft(d => ({ ...d, cap: e.target.value as Filters['cap'] }))}>
              <option value="">All</option>
              <option value="large">Large (above ₹1 lakh Cr)</option>
              <option value="mid">Mid (₹30,000 Cr – ₹1 lakh Cr)</option>
              <option value="small">Small (below ₹30,000 Cr)</option>
            </select>
          </div>
          {field('min_score', 'Minimum score', 'e.g. 60', 'StockSense score, 0–100')}
        </div>
        <div className="g3" style={{ marginBottom: 16 }}>
          {field('max_pe', 'Maximum P/E', 'e.g. 25', 'Price to earnings: lower means cheaper per rupee of profit')}
          {field('min_roe', 'Minimum ROE %', 'e.g. 15', 'Return on equity: profit on every ₹100 of shareholders’ money')}
          {field('max_de', 'Maximum debt / equity', 'e.g. 1', 'Borrowing for every rupee shareholders own')}
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 16 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--cream-dim)', cursor: 'pointer' }}
            title="Promoters and directors bought more of their own company's shares on the market than they sold (the year to the end of NSE's insider feed)">
            <input type="checkbox" checked={draft.insiders === 'buying'} onChange={e => setDraft(d => ({ ...d, insiders: e.target.checked ? 'buying' : '' }))} />
            Insiders buying
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--cream-dim)', cursor: 'pointer' }}
            title="Leave out companies that filed a red flag in the past year: a default, insolvency, a forensic audit, an auditor resigning, operations stopped or results delayed">
            <input type="checkbox" checked={draft.red_flags === 'none'} onChange={e => setDraft(d => ({ ...d, red_flags: e.target.checked ? 'none' : '' }))} />
            No red flags in the past year
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--cream-dim)', cursor: 'pointer' }}
            title="Foreign investors or mutual funds raised their stake by a point or more over the past year (from shareholding filings)">
            <input type="checkbox" checked={draft.funds === 'buying'} onChange={e => setDraft(d => ({ ...d, funds: e.target.checked ? 'buying' : '' }))} />
            Funds buying
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--cream-dim)', cursor: 'pointer' }}
            title="Promoters have pledged none of their shares as loan security (or the company has no promoter group), from pledge disclosures and shareholding filings">
            <input type="checkbox" checked={draft.pledges === 'none'} onChange={e => setDraft(d => ({ ...d, pledges: e.target.checked ? 'none' : '' }))} />
            No promoter pledges
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--cream-dim)', cursor: 'pointer' }}
            title="Promoters pledged or tied up 5+ percentage points more of their stake over the past year: worth understanding why (from shareholding filings)">
            <input type="checkbox" checked={draft.pledges === 'rising'} onChange={e => setDraft(d => ({ ...d, pledges: e.target.checked ? 'rising' : '' }))} />
            Pledges rising (warning)
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn-gold-main" onClick={() => run()}><span>Run screener ↗</span></button>
          <button className="btn-ghost" onClick={reset}>Reset</button>
          <span style={{ fontSize: 10, color: 'var(--cream-mute)', marginLeft: 4 }}>
            P/E, ROE and debt filters skip companies without that figure. Click a column to sort, a row to open the company.
          </span>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 3, height: 16, background: 'var(--gold)', borderRadius: 2 }} />
            <span className="ct" style={{ marginBottom: 0 }}>Results{data ? ` · ${data.total.toLocaleString('en-IN')} stocks` : ''}</span>
          </div>
          {data && data.total > PAGE_SIZE && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 10, color: 'var(--cream-mute)', fontFamily: 'var(--f-mono)' }}>
              <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>‹</button>
              <span>Page {page} of {pages}</span>
              <button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))}>›</button>
            </div>
          )}
        </div>

        {offline ? (
          <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.8 }}>
            StockSense&apos;s data isn&apos;t reachable right now, so the screener has no data.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', opacity: loading ? 0.55 : 1, transition: 'opacity .2s' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 28 }}>#</th>
                  {th('name', 'Company', 'left')}
                  <th>Sector</th>
                  {th('score', 'Score', 'center')}
                  {th('market_cap', 'Market cap')}
                  {th('change_pct', dated(late, 'Today', d => d, 'Move'))}
                  {th('pe', 'P/E')}
                  {th('roe', 'ROE')}
                  {th('de', 'D/E')}
                </tr>
              </thead>
              <tbody>
                {data?.results.map((r, i) => (
                  <tr key={r.symbol} onClick={() => router.push(companyHref(r.symbol))} style={{ cursor: 'pointer' }}>
                    <td style={{ color: 'var(--cream-mute)', fontFamily: 'var(--f-mono)', fontSize: 10 }}>{String((page - 1) * PAGE_SIZE + i + 1).padStart(2, '0')}</td>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: '-0.3px', color: 'var(--cream)' }}>{r.name ?? r.symbol}</div>
                      <div style={{ fontFamily: 'var(--f-mono)', fontSize: 9, color: 'var(--gold)', marginTop: 2 }}>{r.symbol}</div>
                    </td>
                    <td><span className="ct" style={{ marginBottom: 0 }}>{r.sector_label}</span></td>
                    <td style={{ textAlign: 'center', fontFamily: 'var(--f-mono)', fontWeight: 600, color: stockScoreColor(r.score) }}>{r.score ?? '—'}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--f-mono)', fontSize: 11 }}>{fmtCrore(r.market_cap)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--f-mono)', fontSize: 11, color: (r.change_pct ?? 0) < 0 ? 'var(--red)' : 'var(--green)' }}>{fmtPct(r.change_pct, 2, true)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--f-mono)', fontSize: 11 }}>{fmtNum(r.pe)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--f-mono)', fontSize: 11 }}>{fmtPct(r.roe)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--f-mono)', fontSize: 11 }}>{fmtNum(r.de, 2)}</td>
                  </tr>
                ))}
                {data && data.results.length === 0 && (
                  <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--cream-mute)', padding: 24 }}>No company passes these filters. Loosen one and run again.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 12 }}>
          Screens describe companies by their numbers; they are a starting point for reading, not a list of recommendations.
        </p>
      </div>
    </div>
  );
}
