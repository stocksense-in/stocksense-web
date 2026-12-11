'use client';
// What a monthly SIP into NIFTY 50 actually returned from every start month since 2012, for 3, 5, 7
// and 10 years (GET /learn/sip-history): the spread of outcomes behind the goals page's single planning
// rate. Plain SVG in the manner of components/charts/PaperValueChart.tsx; the maths is in lib/sipHistory.ts.
import { useEffect, useMemo, useState } from 'react';
import type { SipHistory as SipHistoryDoc } from '@/lib/api';
import { api, fmtRupees } from '@/lib/api';
import { RATES } from '@/lib/goals';
import { bins, monthName, pct, scale, share, shareAtLeast, signed, summary } from '@/lib/sipHistory';

const W = 640, H = 110, GAP = 2;
const mono = { fontFamily: 'var(--f-mono)' } as const;
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const day = (iso: string | null) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const dim = { fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7 } as const;

function Stat({ label, value, sub, color = 'var(--cream)' }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{ minWidth: 130, flex: '1 1 130px' }}>
      <div className="field-label">{label}</div>
      <div style={{ ...mono, fontSize: 18, color, lineHeight: 1.2 }}>{value}</div>
      {sub && <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

export function SipHistory() {
  const [doc, setDoc] = useState<SipHistoryDoc | null | undefined>(undefined);
  const [years, setYears] = useState(5);
  const [amount, setAmount] = useState(10_000);

  useEffect(() => {
    let alive = true;
    api.sipHistory().then(d => { if (alive) setDoc(d); });
    return () => { alive = false; };
  }, []);

  const period = doc?.periods.find(p => p.years === years) ?? doc?.periods[0];
  const chart = useMemo(() => {
    if (!period) return null;
    const b = bins(period.windows);
    const lo = b[0].lo, hi = b[b.length - 1].hi, span = hi - lo || 1;
    const x = (r: number) => ((r - lo) / span) * W;
    const top = Math.max(...b.map(v => v.count));
    return { b, lo, hi, x, top, at: (r: number) => `${Math.min(100, Math.max(0, ((r - lo) / span) * 100))}%` };
  }, [period]);

  if (!doc || !period || !chart) return null;  // still loading, or the API has no SIP history yet
  const amt = Math.max(0, amount);
  const money = (v: number) => rupees(scale(v, doc.amount, amt));
  const invested = amt * period.months;
  const reached = shareAtLeast(period.windows, RATES.equity);
  const fd = doc.fd_rate;

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="ct">What monthly SIPs into {doc.index} actually returned</div>
      <div style={{ ...dim, marginBottom: 12 }}>
        Planning rates are one number; real markets give a spread. Here the same amount went into {doc.index} on the first
        trading day of every month, starting in each month from {doc.first_month ? monthName(doc.first_month) : 'the first'} on,
        and was valued {years} years later. Each start month is one outcome.
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
        <label style={{ display: 'block', width: 180 }}>
          <div className="field-label">Monthly SIP (₹)</div>
          <input className="fi" type="number" min={0} step={500} value={amount} onChange={e => setAmount(Number(e.target.value))} />
        </label>
        <div>
          <div className="field-label">Kept for</div>
          <div className="seg-row" role="tablist" aria-label="Holding period">
            {doc.periods.map(p => (
              <button key={p.years} role="tab" aria-selected={p.years === period.years}
                className={`seg-btn${p.years === period.years ? ' active' : ''}`} onClick={() => setYears(p.years)}>
                {p.years} years
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
        <Stat label="Median yearly return" value={signed(period.median_xirr)} color="var(--gold)"
          sub="Half the start months did better, half worse" />
        <Stat label="Middle 80% of start months" value={`${signed(period.p10_xirr)} to ${signed(period.p90_xirr)}`}
          sub="One in ten did worse, one in ten better" />
        <Stat label="Put in" value={rupees(invested)} sub={`${rupees(amt)} × ${period.months} months`} />
        <Stat label="Median end value" value={money(period.median_value)}
          sub={`Middle 80%: ${money(period.p10_value)} to ${money(period.p90_value)}. At ${pct(fd, 0)}: ${money(period.fd_value)}`} />
      </div>

      <div style={{ fontSize: 11.5, color: 'var(--cream)', lineHeight: 1.7, marginBottom: 12 }}>
        {summary(period, fd)} That turned {rupees(invested)} into {money(period.worst.value)}. The best started in{' '}
        {monthName(period.best.start)}: {signed(period.best.xirr)} a year, {money(period.best.value)}.
      </div>

      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }}
          role="img" aria-label={`How many of ${period.count} start months ended at each yearly return, from ${signed(period.worst.xirr)} to ${signed(period.best.xirr)}; the median was ${signed(period.median_xirr)}.`}>
          {chart.b.map(b => {
            const mid = (b.lo + b.hi) / 2;
            const h = (b.count / chart.top) * (H - 8);
            const fill = mid < 0 ? 'var(--red)' : mid < fd ? 'var(--cream-mute)' : 'var(--gold)';
            return (
              <rect key={b.lo} x={chart.x(b.lo) + GAP / 2} width={Math.max(1, chart.x(b.hi) - chart.x(b.lo) - GAP)}
                y={H - h} height={h} style={{ fill }} opacity={0.85}>
                <title>{`${signed(b.lo, 0)} to ${signed(b.hi, 0)} a year: ${b.count} start month${b.count === 1 ? '' : 's'}`}</title>
              </rect>
            );
          })}
          {fd > chart.lo && fd < chart.hi && (
            <line x1={chart.x(fd)} x2={chart.x(fd)} y1={0} y2={H} style={{ stroke: 'var(--cream-dim)' }} strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          )}
          {chart.lo < 0 && <line x1={chart.x(0)} x2={chart.x(0)} y1={0} y2={H} style={{ stroke: 'var(--border-bright)' }} strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {fd > chart.lo && fd < chart.hi && (
          <div style={{ position: 'absolute', top: 0, left: chart.at(fd), marginLeft: 4, fontSize: 9, color: 'var(--cream-dim)', ...mono, pointerEvents: 'none' }}>
            FD {pct(fd, 0)}
          </div>
        )}
      </div>

      {/* the 10–90% range and the median, on the same scale as the bars */}
      <div style={{ position: 'relative', height: 14, marginTop: 6 }} aria-hidden>
        <div style={{ position: 'absolute', top: 6, left: 0, right: 0, height: 2, background: 'var(--border)' }} />
        <div style={{ position: 'absolute', top: 4, height: 6, left: chart.at(period.p10_xirr), borderRadius: 3,
          width: `calc(${chart.at(period.p90_xirr)} - ${chart.at(period.p10_xirr)})`, background: 'rgba(201,168,76,0.45)' }} />
        <div style={{ position: 'absolute', top: 1, height: 12, width: 2, marginLeft: -1, left: chart.at(period.median_xirr), background: 'var(--gold)' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--cream-mute)', marginTop: 4, ...mono, flexWrap: 'wrap', gap: 6 }}>
        <span>Worst {signed(period.worst.xirr)}</span>
        <span>Middle 80% {signed(period.p10_xirr)} to {signed(period.p90_xirr)} · median {signed(period.median_xirr)}</span>
        <span>Best {signed(period.best.xirr)}</span>
      </div>
      <div style={{ display: 'flex', gap: 14, fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 8, flexWrap: 'wrap' }}>
        <span><span style={{ color: 'var(--red)' }}>■</span> lost money</span>
        <span><span style={{ color: 'var(--cream-mute)' }}>■</span> gained, less than {pct(fd, 0)}</span>
        <span><span style={{ color: 'var(--gold)' }}>■</span> beat {pct(fd, 0)} a year</span>
        <span>Bars: number of start months at each yearly return</span>
      </div>

      <div style={{ ...dim, marginTop: 12 }}>
        The goals above plan with {pct(RATES.equity, 0)} a year for shares; {share(reached)} of these {years}-year SIPs
        reached it. Longer periods narrow the spread but don&apos;t remove it.
      </div>
      <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.7, marginTop: 8 }}>
        {doc.includes_dividends ? '' : `The ${doc.index} price index, so dividends are left out`
          + (doc.dividend_yield ? `: they averaged about ${pct(doc.dividend_yield, 1)} a year, which an index fund would have reinvested. ` : '. ')}
        Fund costs and tax are not included. Start months overlap, so these are not {period.count} separate tries: every{' '}
        {years}-year result here comes from the same years, {doc.first_month?.slice(0, 4)} to {doc.valued_to?.slice(0, 4)}, one
        stretch of history. Valued to {day(doc.valued_to)}. What happened, not a forecast.
      </div>
    </div>
  );
}
