'use client';
// Mutual fund explorer: every current direct-plan growth fund from AMFI, by category, searchable and
// sortable, with one fund open in detail. The address carries the view (lib/mf.ts), so it can be shared.
import { Suspense, useEffect, useState } from 'react';
import { useKept } from '@/components/kept';
import { fundFromPath, fundsAddress } from '@/lib/addresses';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import {
  fmtAge, fmtDate, type FundCategories, type FundList, fromQuery, groupCategories, listQuery, MAX_Q, orderOf, PAGE_SIZE, pages,
  pct, type Sort, SORTS, sortBy, toQuery, type View,
} from '@/lib/mf';
import { FundDetail } from '@/components/funds/FundDetail';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, MAX_Q);

export function FundsPage() {
  return <Suspense fallback={null}><Explorer /></Suspense>;
}

function Explorer() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view: View = { ...fromQuery(params), code: fundFromPath(pathname) ?? undefined };
  const key = toQuery(view);
  const [cats, setCats] = useState<FundCategories | null | undefined>(undefined);
  const [draft, setDraft] = useState(view.q);
  const [seenQ, setSeenQ] = useState(view.q);
  const [result, setResult] = useKept<{ key: string; data: FundList | null } | null>('classic-list', null);
  const [message, setMessage] = useState('');

  // A shared link or back/forward changes the search words: show them, unless they're what's being typed.
  if (view.q !== seenQ) {
    setSeenQ(view.q);
    if (norm(draft) !== view.q) setDraft(view.q);
  }

  const go = (v: View, push = false) => {
    const q = toQuery(v);
    const url = fundsAddress(q, result?.data?.funds.find(f => f.code === v.code)?.name);
    if (push) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
    setMessage('');
  };

  useEffect(() => {
    const ctl = new AbortController();
    api.mfCategories(ctl.signal).then(c => { if (!ctl.signal.aborted) setCats(c); });
    return () => ctl.abort();
  }, []);

  // Search as you type, after a short pause.
  useEffect(() => {
    const v = fromQuery(key);
    if (norm(draft) === v.q) return;
    const t = setTimeout(() => {
      const q = toQuery({ ...v, q: draft, page: 1 });
      router.replace(fundsAddress(q), { scroll: false });
    }, 350);
    return () => clearTimeout(t);
  }, [draft, key, router]);

  const lkey = JSON.stringify(listQuery(view));
  useEffect(() => {
    const ctl = new AbortController();
    api.mfFunds(JSON.parse(lkey), ctl.signal).then(data => { if (!ctl.signal.aborted) setResult({ key: lkey, data }); });
    return () => ctl.abort();
  }, [lkey, setResult]);

  const loading = result?.key !== lkey;
  const data = result?.data ?? null;
  const offline = (!loading && result !== null && data === null) || cats === null;
  const total = data?.total ?? 0;
  const last = pages(total);
  const groups = groupCategories(cats?.categories ?? []);
  const current = cats?.categories.find(c => c.category === view.category);
  const order = orderOf(view);
  const open = (code: number) => go({ ...view, code }, true);

  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href)
      .then(() => setMessage('Link to this view copied.'), () => setMessage('Copy the address bar to share this view.'));
  };

  const th = (s: Sort, label: string, align: 'left' | 'right' = 'right', title?: string) => (
    <th style={{ textAlign: align, cursor: 'pointer', whiteSpace: 'nowrap' }} title={title} onClick={() => go(sortBy(view, s))}
      aria-sort={view.sort === s ? (order === 'asc' ? 'ascending' : 'descending') : undefined}>
      {label}{view.sort === s ? (order === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const num = (v: number | null, digits = 1) => (
    <td style={{ textAlign: 'right', ...mono, fontSize: 11, color: v != null && v < 0 ? 'var(--red)' : undefined }}>{pct(v, digits)}</td>
  );

  return (
    <div>
      {view.code && (
        <FundDetail key={view.code} code={view.code} notes={cats?.notes ?? {}}
          onCategory={category => go({ ...view, category, q: '', page: 1, code: undefined }, true)}
          onClose={() => go({ ...view, code: undefined }, true)} />
      )}

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ width: 3, height: 16, background: 'var(--gold)', borderRadius: 2 }} />
          <span className="ct" style={{ marginBottom: 0 }}>Mutual funds · direct plans, growth option</span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          {cats?.as_of && <span className="pill pill-gold">NAVs to {fmtDate(cats.as_of)}</span>}
        </div>

        <div className="g3" style={{ marginBottom: 12 }}>
          <div>
            <div className="field-label">Search</div>
            <input className="fi" value={draft} maxLength={MAX_Q} placeholder="Fund or AMC name, e.g. parag parikh"
              aria-label="Search funds by name or AMC" onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') go({ ...view, q: norm(draft), page: 1 }); }} />
          </div>
          <div>
            <div className="field-label">Category</div>
            <select className="fi" value={view.category} aria-label="Category"
              onChange={e => go({ ...view, category: e.target.value, page: 1 })}>
              <option value="">All categories{cats ? ` (${cats.categories.reduce((n, c) => n + c.funds, 0).toLocaleString('en-IN')})` : ''}</option>
              {groups.map(g => (
                <optgroup key={g.kind} label={`${g.label} · ${g.funds} funds`}>
                  {g.categories.map(c => <option key={c.category} value={c.category}>{c.category} ({c.funds})</option>)}
                </optgroup>
              ))}
              {view.category && !current && <option value={view.category}>{view.category}</option>}
            </select>
          </div>
          <div>
            <div className="field-label">Sort by</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <select className="fi" value={view.sort} aria-label="Sort by" onChange={e => go(sortBy(view, e.target.value as Sort))}>
                {SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
              <button className="btn-ghost" style={{ padding: '6px 10px', whiteSpace: 'nowrap' }} onClick={() => go(sortBy(view, view.sort))}
                title="Flip the order" aria-label={order === 'asc' ? 'Smallest first: flip' : 'Largest first: flip'}>
                {order === 'asc' ? '▲' : '▼'}
              </button>
            </div>
          </div>
        </div>

        {current ? (
          <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7 }}>
            <span style={{ color: 'var(--gold)' }}>Typical {current.category} fund</span> (median of {current.funds}):{' '}
            <span style={mono}>1y {pct(current.median.return_1y)} · 3y {pct(current.median.return_3y)} · 5y {pct(current.median.return_5y)}
              {' '}· volatility {pct(current.median.volatility)} · worst fall {pct(current.median.max_drawdown)}</span>.
            Compare a fund with this, not with funds of other categories.
          </div>
        ) : (
          <div style={{ fontSize: 10.5, color: 'var(--cream-mute)', lineHeight: 1.7 }}>
            {groups.map(g => <span key={g.kind}><span style={{ color: 'var(--cream-dim)' }}>{g.label}:</span> {g.note} </span>)}
            Pick a category to compare like with like.
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <button className="btn-ghost" onClick={copyLink} title="The address holds the view, so the link opens it">Copy link</button>
          {(view.category || view.q || view.sort !== 'return_3y' || view.order) && (
            <button className="btn-ghost" onClick={() => { setDraft(''); go({ category: '', q: '', sort: 'return_3y', page: 1, code: view.code }); }}>Reset</button>
          )}
          {message && <span style={{ fontSize: 10, color: 'var(--cream-mute)' }}>{message}</span>}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 3, height: 16, background: 'var(--gold)', borderRadius: 2 }} />
            <span className="ct" style={{ marginBottom: 0 }}>{data ? `${total.toLocaleString('en-IN')} funds` : 'Funds'}</span>
          </div>
          {data && total > PAGE_SIZE && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 10, color: 'var(--cream-mute)', ...mono }}>
              <button className="btn-ghost" disabled={view.page <= 1} aria-label="Previous page" onClick={() => go({ ...view, page: view.page - 1 })}>‹</button>
              <span>Page {Math.min(view.page, last)} of {last}</span>
              <button className="btn-ghost" disabled={view.page >= last} aria-label="Next page" onClick={() => go({ ...view, page: view.page + 1 })}>›</button>
            </div>
          )}
        </div>

        {offline ? (
          <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.8 }}>
            StockSense&apos;s data isn&apos;t reachable right now, so there is no fund data.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', opacity: loading ? 0.55 : 1, transition: 'opacity .2s' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 28 }}>#</th>
                  {th('name', 'Fund', 'left')}
                  {th('return_1y', '1Y')}
                  {th('return_3y', '3Y', 'right', 'A year, over 3 years (CAGR)')}
                  {th('return_5y', '5Y', 'right', 'A year, over 5 years (CAGR)')}
                  {th('rolling_3y_beat_pct', 'Consistency', 'right', 'Share of rolling 3-year periods ahead of the category median')}
                  {th('volatility', 'Volatility', 'right', 'Yearly swing of weekly returns over 3 years: lower is steadier')}
                  {th('max_drawdown', 'Worst fall', 'right', 'Largest fall from a peak in the history held')}
                  {th('age_years', 'Age')}
                </tr>
              </thead>
              <tbody>
                {data?.funds.map((f, i) => (
                  <tr key={f.code} onClick={() => open(f.code)} style={{ cursor: 'pointer', background: f.code === view.code ? 'rgba(201,168,76,0.05)' : undefined }}>
                    <td style={{ color: 'var(--cream-mute)', ...mono, fontSize: 10 }}>{String((view.page - 1) * PAGE_SIZE + i + 1).padStart(2, '0')}</td>
                    <td style={{ minWidth: 220 }}>
                      <a href={fundsAddress(toQuery({ ...view, code: f.code }), f.name)} onClick={e => { e.preventDefault(); e.stopPropagation(); open(f.code); }}
                        style={{ fontWeight: 700, fontSize: 12, letterSpacing: '-0.3px', color: 'var(--cream)', textDecoration: 'none' }}>{f.name}</a>
                      <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 2 }}>
                        {f.amc}{view.category ? '' : ` · ${f.category}`}{f.tracks ? ` · tracks ${f.tracks}` : ''}
                      </div>
                    </td>
                    {num(f.return_1y)}
                    {num(f.return_3y)}
                    {num(f.return_5y)}
                    {num(f.rolling_3y_beat_pct, 0)}
                    {num(f.volatility)}
                    {num(f.max_drawdown, 0)}
                    <td style={{ textAlign: 'right', ...mono, fontSize: 11, whiteSpace: 'nowrap' }}>{fmtAge(f.age_years)}</td>
                  </tr>
                ))}
                {data && data.funds.length === 0 && (
                  <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--cream-mute)', padding: 24 }}>
                    {total > 0 ? <button className="btn-ghost" onClick={() => go({ ...view, page: 1 })}>Back to page 1</button>
                      : 'No fund matches. Try fewer words or another category.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 12, lineHeight: 1.6 }}>
          Returns are after each fund&apos;s costs; funds too young for a figure sort last. Click a fund for its NAV chart, what each figure
          means and whether it passes the goal planner&apos;s checks. Past returns describe what happened, not what will: a list to learn from, not a recommendation.
        </p>
      </div>
    </div>
  );
}
