'use client';
// One fund on /funds/<code>-<name>: its NAV chart, each figure against its category's typical fund with
// what it means and a healthy range, and whether it passes the goal planner's checks for its kind
// (the planner's own rules from lib/funds.ts). Readings and ranges: lib/mf.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, fmtRupees } from '@/lib/api';
import { FUND_QUERIES, MIN_BEAT, MIN_PERIODS, pickFunds, rule, SHOW } from '@/lib/funds';
import {
  fmtAge, fmtDate, type FundDetail as Detail, type FundSummary, healthy, kindOf, lastYears, minAge, navChange, pct, plannerKind, pts, RANGES,
  readAge, readConsistency, readDrawdown, readReturn, readVolatility, type Reading, type Tone, verdict,
} from '@/lib/mf';
import { NavChart } from '@/components/charts/NavChart';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const muted = { fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6 } as const;
const PILL: Record<Tone, string> = { good: 'pill pill-g', fair: 'pill pill-gold', weak: 'pill pill-r' };

function ToneTag({ tone, words }: { tone: Tone | null; words: Record<Tone, string> }) {
  return tone ? <span className={PILL[tone]}>{words[tone]}</span> : null;
}

function Metric({ title, value, sub, reading, words, meaning, range }: {
  title: string; value: string; sub?: string; reading?: Reading; words?: Record<Tone, string>; meaning?: string; range: string;
}) {
  return (
    <div style={{ background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 6, padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span className="ct" style={{ marginBottom: 0 }}>{title}</span>
        {reading && words && <ToneTag tone={reading.tone} words={words} />}
      </div>
      <div style={{ fontSize: 20, color: 'var(--cream)', letterSpacing: '-0.5px', ...mono }}>{value}</div>
      {sub && <div style={{ ...muted, ...mono, fontSize: 9.5 }}>{sub}</div>}
      {reading?.text && <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.55, marginTop: 6 }}>{reading.text}</div>}
      {meaning && <div style={{ ...muted, marginTop: 6 }}><span style={{ color: 'var(--cream-dim)' }}>What it means:</span> {meaning}</div>}
      <div style={{ ...muted, marginTop: 4 }}><span style={{ color: 'var(--gold)' }}>Healthy:</span> {range}</div>
    </div>
  );
}

const RET_WORDS: Record<Tone, string> = { good: 'Ahead', fair: 'In line', weak: 'Behind' };

export function FundDetail({ code, notes, onCategory, onClose }: {
  code: number; notes: Record<string, string>; onCategory: (category: string) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<{ code: number; data: Detail | null } | null>(null);
  const [range, setRange] = useState('all');

  useEffect(() => {
    const ctl = new AbortController();
    api.mfFund(code, ctl.signal).then(data => { if (!ctl.signal.aborted) setLoaded({ code, data }); });
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return () => ctl.abort();
  }, [code]);

  const f = loaded?.code === code ? loaded.data : undefined;

  return (
    <div ref={ref} className="card card-gold" style={{ marginBottom: 14, scrollMarginTop: 12 }} aria-live="polite">
      {f === undefined && <div style={muted}>Loading the fund…</div>}
      {f === null && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--cream-dim)' }}>
            No current direct-plan growth fund has AMFI code <span style={mono}>{code}</span>, or the fund data can&apos;t be reached right now.
          </div>
          <button className="btn-ghost" onClick={onClose}>Close</button>
        </div>
      )}
      {f && <Body f={f} notes={notes} range={range} setRange={setRange} onCategory={onCategory} onClose={onClose} />}
    </div>
  );
}

function Body({ f, notes, range, setRange, onCategory, onClose }: {
  f: Detail; notes: Record<string, string>; range: string; setRange: (r: string) => void;
  onCategory: (category: string) => void; onClose: () => void;
}) {
  const kind = kindOf(f);
  const med = f.category_median;
  const planner = plannerKind(f, FUND_QUERIES);
  const need = minAge(kind, planner?.q);
  const years = RANGES.find(r => r.key === range)?.years ?? null;
  const shown = useMemo(() => lastYears(f.weekly, years), [f.weekly, years]);
  const move = navChange(shown);
  const dates = useMemo(() => shown.map(p => p.date), [shown]);
  const lines = useMemo(() => [{ label: 'NAV', color: 'var(--gold)', values: shown.map(p => p.nav) }], [shown]);
  const navFmt = (v: number) => fmtRupees(v, v >= 100 ? 0 : 2);

  const returns = ([[1, f.return_1y, med?.return_1y], [3, f.return_3y, med?.return_3y], [5, f.return_5y, med?.return_5y]] as const)
    .map(([y, v, m]) => ({ y, v, m: m ?? null, r: readReturn(v, m, y) }));

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ minWidth: 0, flex: '1 1 320px' }}>
          <div style={{ fontFamily: 'var(--f-display)', fontSize: 20, color: 'var(--cream)', lineHeight: 1.25 }}>{f.name}</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6, fontSize: 10.5, color: 'var(--cream-dim)' }}>
            <span>{f.amc}</span>
            <span style={{ color: 'var(--cream-mute)' }}>·</span>
            <button className="pill pill-gold" style={{ cursor: 'pointer' }} title={`Show every ${f.category} fund`} onClick={() => onCategory(f.category)}>
              {f.category}
            </button>
            {f.tracks && <span className="pill pill-b">Tracks {f.tracks}</span>}
            <span style={{ color: 'var(--cream-mute)', ...mono, fontSize: 9.5 }}>AMFI {f.code}{f.isin ? ` · ${f.isin}` : ''}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 9, color: 'var(--cream-mute)', letterSpacing: '1.4px', textTransform: 'uppercase' }}>NAV</div>
            <div style={{ fontSize: 18, color: 'var(--cream)', ...mono }}>{fmtRupees(f.nav, 4)}</div>
            <div style={{ ...muted, fontSize: 9 }}>{fmtDate(f.nav_date)}</div>
          </div>
          <button className="btn-ghost" style={{ padding: '5px 10px', fontSize: 10 }} onClick={onClose} aria-label="Close this fund">✕ Close</button>
        </div>
      </div>

      <div className="chart-wrap" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div style={{ fontSize: 9, fontWeight: 500, letterSpacing: '1.8px', textTransform: 'uppercase', color: 'var(--cream-mute)' }}>
            NAV · each week
            {move && (
              <span style={{ marginLeft: 10, letterSpacing: 0, textTransform: 'none', ...mono, color: move.total < 0 ? 'var(--red)' : 'var(--green)' }}>
                {pct(move.total, 1, true)}{move.yearly != null && <span style={{ color: 'var(--cream-dim)' }}> · {pct(move.yearly)} a year over {move.years.toFixed(1)} years</span>}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {RANGES.map(r => (
              <button key={r.key} onClick={() => setRange(r.key)} className="seg-btn" aria-pressed={r.key === range}
                style={{ fontSize: 9, padding: '3px 8px', borderRadius: 3, ...mono, background: r.key === range ? 'rgba(201,168,76,0.12)' : 'transparent',
                  color: r.key === range ? 'var(--gold)' : 'var(--cream-mute)', border: `1px solid ${r.key === range ? 'var(--border-bright)' : 'var(--border)'}` }}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <NavChart dates={dates} lines={lines} format={navFmt}
          label={`NAV of ${f.name} from ${fmtDate(dates[0])} to ${fmtDate(dates[dates.length - 1])}`} />
        <div style={{ ...muted, fontSize: 9, marginTop: 4 }}>
          NAV is the value of one unit after the fund&apos;s costs; the growth option keeps dividends inside it. History held from {fmtDate(f.history_from)}.
          {f.drawdown_peak && f.drawdown_trough && f.max_drawdown != null && f.max_drawdown < 0 &&
            ` Worst fall: ${pct(f.max_drawdown)} from ${fmtDate(f.drawdown_peak)} to ${fmtDate(f.drawdown_trough)}.`}
        </div>
      </div>

      <div style={{ background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 6, padding: '12px 14px', marginBottom: 12 }}>
        <div className="ct" style={{ marginBottom: 8 }}>Returns against the typical {f.category} fund</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl">
            <thead>
              <tr><th>Period</th><th style={{ textAlign: 'right' }}>This fund</th><th style={{ textAlign: 'right' }}>Category median</th><th style={{ textAlign: 'right' }}>Gap</th><th /></tr>
            </thead>
            <tbody>
              {returns.map(({ y, v, m, r }) => (
                <tr key={y}>
                  <td style={{ fontSize: 11 }}>{y === 1 ? '1 year' : `${y} years, a year`}</td>
                  <td style={{ textAlign: 'right', ...mono, fontSize: 12, color: v != null && v < 0 ? 'var(--red)' : 'var(--cream)' }}>{pct(v)}</td>
                  <td style={{ textAlign: 'right', ...mono, fontSize: 11, color: 'var(--cream-dim)' }}>{pct(m)}</td>
                  <td style={{ textAlign: 'right', ...mono, fontSize: 11, color: 'var(--cream-dim)' }}>{v != null && m != null ? pts(v - m) : '—'}</td>
                  <td style={{ textAlign: 'right' }}><ToneTag tone={r.tone} words={RET_WORDS} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ ...muted, marginTop: 8 }}>
          {f.mixed && !f.kin ? `${f.category} funds hold very different things, so there is no median to compare with.` : `The median is the middle of ${f.category_funds} current ${f.kin ?? f.category} funds.`} {returns.find(x => x.v == null)?.r.text ?? ''}
        </div>
        <div style={{ ...muted, marginTop: 4 }}><span style={{ color: 'var(--cream-dim)' }}>What it means:</span> {notes.return_3y ?? 'Average yearly return (CAGR).'} After the fund&apos;s costs.</div>
        <div style={{ ...muted, marginTop: 4 }}><span style={{ color: 'var(--gold)' }}>Healthy:</span> {healthy('return', kind)}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10, marginBottom: 12 }}>
        <Metric title="Consistency" value={pct(f.rolling_3y_beat_pct, 0)}
          sub={med?.rolling_3y_beat_pct != null ? `category median ${pct(med.rolling_3y_beat_pct, 0)}` : undefined}
          reading={readConsistency(f.rolling_3y_beat_pct, f.rolling_3y_periods)} words={{ good: 'Strong', fair: 'Average', weak: 'Weak' }}
          meaning={notes.rolling_3y_beat_pct} range={healthy('consistency', kind)} />
        <Metric title="Volatility" value={pct(f.volatility)} sub={med?.volatility != null ? `category median ${pct(med.volatility)}` : undefined}
          reading={readVolatility(f.volatility, med?.volatility)} words={{ good: 'Steadier', fair: 'Typical', weak: 'Bumpier' }}
          meaning={notes.volatility} range={healthy('volatility', kind)} />
        <Metric title="Worst fall" value={pct(f.max_drawdown)} sub={med?.max_drawdown != null ? `category median ${pct(med.max_drawdown)}` : undefined}
          reading={readDrawdown(f.max_drawdown, med?.max_drawdown, f.history_from, f.launched)} words={{ good: 'Shallower', fair: 'Typical', weak: 'Deeper' }}
          meaning={notes.max_drawdown} range={healthy('max_drawdown', kind)} />
        <Metric title="Age" value={fmtAge(f.age_years)} sub={f.launched ? `launched ${fmtDate(f.launched)}` : `NAVs from ${fmtDate(f.history_from)}`}
          reading={readAge(f.age_years, need)} words={{ good: 'Long enough', fair: 'Long enough', weak: 'Short record' }}
          meaning={notes.age_years} range={healthy('age', kind, need)} />
        <Metric title="Minimum investment" value={f.min_investment != null ? fmtRupees(f.min_investment, 0) : '—'}
          sub={f.min_investment == null ? 'not in AMFI’s scheme list' : 'lump sum'} meaning={notes.min_investment} range={healthy('min_investment', kind)} />
        <Metric title="Cost" value="Not yet" sub="expense ratio"
          meaning="The expense ratio is the yearly fee, taken out of the NAV a little each day. AMFI doesn’t publish it in its NAV files, so it isn’t shown here yet; the returns above are already after it."
          range="Direct plans cost less than the regular plan of the same fund; index funds usually cost the least." />
      </div>

      <PlannerChecks f={f} />

      <div style={{ ...muted, fontSize: 9, marginTop: 10 }}>
        From AMFI&apos;s daily NAVs, direct plan, growth option. Past returns describe what happened, not what will; this is for learning, not advice to buy or sell.
      </div>
    </>
  );
}

function PlannerChecks({ f }: { f: Detail }) {
  const { code, category, tracks } = f;
  const planner = useMemo(() => plannerKind({ category, tracks }, FUND_QUERIES), [category, tracks]);
  const [peers, setPeers] = useState<{ code: number; funds: FundSummary[] | null } | null>(null);

  // Every fund of the planner's kind, so its own rules decide whether this one passes and where it ranks.
  useEffect(() => {
    if (!planner) return;
    const ctl = new AbortController();
    const { q } = planner;
    api.mfFunds({ category: q.category, tracks: q.tracks, sort: 'return_3y', order: 'desc', limit: 500 }, ctl.signal)
      .then(r => { if (!ctl.signal.aborted) setPeers({ code, funds: r?.funds ?? null }); });
    return () => ctl.abort();
  }, [planner, code]);

  const v = useMemo(() => {
    if (!planner || peers?.code !== f.code || !peers.funds) return null;
    const peersAndMe = peers.funds.some(p => p.code === f.code) ? peers.funds : [...peers.funds, f];
    return verdict(f, planner.kind, planner.q, pickFunds(peersAndMe, planner.q, peersAndMe.length), SHOW, MIN_PERIODS, MIN_BEAT);
  }, [planner, peers, f]);

  const box = { background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 6, padding: '12px 14px' } as const;
  if (!planner) {
    return (
      <div style={box}>
        <div className="ct" style={{ marginBottom: 6 }}>Goal planner</div>
        <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.6 }}>
          The goal planner doesn&apos;t suggest {f.tracks ? `funds tracking ${f.tracks}` : `${f.category} funds`}: it keeps to {Object.keys(FUND_QUERIES).length} broad
          kinds a beginner can build goals on ({Object.keys(FUND_QUERIES).join(', ')}). <Link href="/goals" style={{ color: 'var(--gold)' }}>Open the planner ↗</Link>
        </div>
      </div>
    );
  }
  return (
    <div style={box}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <span className="ct" style={{ marginBottom: 0 }}>Goal planner&apos;s checks · {planner.kind}</span>
        {v && (v.listed ? <span className="pill pill-g">Listed by the planner</span>
          : v.passes ? <span className="pill pill-gold">Passes</span> : <span className="pill pill-r">Doesn&apos;t pass yet</span>)}
      </div>
      {!v && peers?.code === f.code && peers.funds === null && <div style={muted}>The other funds of this kind can&apos;t be reached right now, so the checks can&apos;t be run.</div>}
      {!v && !(peers?.code === f.code && peers.funds === null) && <div style={muted}>Running the checks…</div>}
      {v && (
        <>
          <div style={{ fontSize: 11, color: 'var(--cream-dim)', lineHeight: 1.6, marginBottom: 8 }}>
            {v.listed
              ? `One of the ${SHOW} funds the goal planner lists for a ${planner.kind}: #${v.rank} of the ${v.of} that pass.`
              : v.passes
                ? `Passes the checks: #${v.rank} of the ${v.of} funds that do, in the planner's order. The planner lists the top ${SHOW}.`
                : `Doesn't pass the planner's checks for a ${planner.kind} yet (${v.of} funds of this kind do).`}
            {v.reason && <> {v.reason}.</>}
          </div>
          <div style={{ display: 'grid', gap: 3, marginBottom: 8 }}>
            {v.checks.map(c => (
              <div key={c.label} style={{ fontSize: 10.5, color: c.ok ? 'var(--cream-dim)' : 'var(--cream)' }}>
                <span style={{ color: c.ok ? 'var(--green)' : 'var(--red)', ...mono, marginRight: 6 }}>{c.ok ? '✓' : '✗'}</span>{c.label}
              </div>
            ))}
          </div>
          <div style={muted}>
            How the planner chooses: {rule(planner.q)} Cost will join the checks once expense ratios are available.{' '}
            <Link href="/goals" style={{ color: 'var(--gold)' }}>Open the planner ↗</Link>
          </div>
        </>
      )}
    </div>
  );
}
