'use client';
// Portfolio check-up for people who already own stocks and funds: what it is worth now, how
// concentrated it is, how its mix compares with the goal planner's for the saved profile, and how
// each holding does on the site's own checks. Rules in lib/checkup.ts. Teaches what to look at;
// never says to sell anything.
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { api, fmtRupees, type StockOut } from '@/lib/api';
import {
  assetMix, concentration, emptyHoldings, HORIZON_YEARS, importPaper, level, LIMITS, mixGap, removeHolding, rows,
  sectorShares, totals, type FundQuote, type Level,
} from '@/lib/checkup';
import { type EtfQuote, quotesFor } from '@/lib/etfHeld';
import { mix } from '@/lib/goals';
import { HORIZONS, RULES } from '@/lib/profile';
import { useHoldings } from '@/lib/holdingsStore';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useProfile } from '@/lib/profileStore';
import { dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { AddHoldings } from '@/components/checkup/AddHoldings';
import { FundCheck, StockCheck } from '@/components/checkup/HoldingChecks';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const note = { fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6, marginTop: 4 } as const;
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const share = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
const signed = (v: number) => `${v >= 0 ? '+' : '-'}${rupees(Math.abs(v))}`;
const tone = (v: number | null) => (v == null ? 'var(--cream-dim)' : v >= 0 ? 'var(--green)' : 'var(--red)');
const PILL: Record<Level, { cls: string; label: string }> = {
  ok: { cls: 'pill pill-g', label: 'Within range' },
  watch: { cls: 'pill pill-gold', label: 'Worth a look' },
  high: { cls: 'pill pill-r', label: 'Concentrated' },
};
const REFRESH_MS = 60_000;

export function CheckupPage() {
  const late = useLate();
  const { state, update, clear } = useHoldings();
  const { portfolio } = usePaperPortfolio();
  const { profile } = useProfile();
  const s = state ?? emptyHoldings();
  const [quotes, setQuotes] = useState<Record<string, StockOut>>({});
  const [funds, setFunds] = useState<Record<number, FundQuote>>({});
  const [etfs, setEtfs] = useState<Record<string, EtfQuote>>({});

  const symbols = useMemo(() => [...new Set(s.holdings.flatMap(h => (h.kind === 'stock' ? [h.symbol] : [])))].sort().join(','), [s.holdings]);
  const codes = useMemo(() => [...new Set(s.holdings.flatMap(h => (h.kind === 'fund' ? [h.code] : [])))].sort().join(','), [s.holdings]);

  // ETFs are added in the new design; here they are valued and shown.
  const units = useMemo(() => [...new Set(s.holdings.flatMap(h => (h.kind === 'etf' ? [h.symbol] : [])))].sort().join(','), [s.holdings]);
  useEffect(() => {
    if (!units) return;
    const ctl = new AbortController();
    api.etfsOf(units, ctl.signal).then(got => {
      if (got && !ctl.signal.aborted) setEtfs(Object.fromEntries(Object.entries(quotesFor(units.split(','), got.etfs)).filter((e): e is [string, EtfQuote] => !!e[1])));
    });
    return () => ctl.abort();
  }, [units]);

  // Live prices for the stocks, every minute.
  useEffect(() => {
    if (!symbols) return;
    const ctl = new AbortController();
    const load = async () => {
      const page = await api.screen({ symbols, page_size: 100 }, ctl.signal);
      if (page && !ctl.signal.aborted) setQuotes(q => ({ ...q, ...Object.fromEntries(page.results.map(x => [x.symbol, x])) }));
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, [symbols]);

  // The latest NAV of each fund (published once a day).
  useEffect(() => {
    if (!codes) return;
    const ctl = new AbortController();
    Promise.all(codes.split(',').map(c => api.mfFund(Number(c), ctl.signal))).then(list => {
      if (!ctl.signal.aborted) setFunds(f => ({ ...f, ...Object.fromEntries(list.filter((x): x is NonNullable<typeof x> => !!x).map(x => [x.code, x])) }));
    });
    return () => ctl.abort();
  }, [codes]);

  const rs = useMemo(() => rows(s, quotes, funds, etfs), [s, quotes, funds, etfs]);
  const t = totals(rs, s.cash);
  const c = concentration(rs);
  const sectors = sectorShares(rs, t.whole);
  const m = assetMix(rs, s.cash);
  const target = profile ? mix(HORIZON_YEARS[profile.horizon], profile.risk) : null;
  const gaps = target ? mixGap(m, target) : [];
  const empty = s.holdings.length === 0 && s.cash === 0;
  const paperCount = portfolio?.positions.length ?? 0;

  return (
    <div>
      <div className="card card-gold" style={{ marginBottom: 14 }}>
        <div className="ct" style={{ color: 'var(--gold)' }}>Check up on what you already own</div>
        <div style={{ fontSize: 11.5, color: 'var(--cream-dim)', lineHeight: 1.7, marginBottom: 12 }}>
          List your shares, mutual funds and cash. You&apos;ll see what they are worth at {dated(late, 'today’s prices', d => `the prices of ${d}`, 'the prices shown here')}, how much rides on
          one company or sector, how the split between shares, bonds and gold compares with the mix for your profile, and how
          each holding does on the checks StockSense uses elsewhere. Every figure comes with the range that is usually
          considered healthy. It shows what to look at; it doesn&apos;t tell you to buy or sell anything. Saved only in this browser.
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-ghost" disabled={!portfolio || paperCount === 0} onClick={() => portfolio && update(importPaper(s, portfolio))}>
            Import my Paper Trading portfolio{paperCount ? ` (${paperCount} stock${paperCount === 1 ? '' : 's'})` : ''}
          </button>
          {!empty && (
            <button className="btn-destruct" onClick={() => { if (window.confirm('Remove every holding and the cash from the check-up?')) clear(); }}>Clear all</button>
          )}
        </div>
      </div>

      <div className="g2" style={{ alignItems: 'start', marginBottom: 12 }}>
        <AddHoldings s={s} update={update} />
        <div className="card">
          <div className="ct">{dated(late, 'Worth now', d => `Worth, share prices of ${d}`, 'Worth')}</div>
          {empty ? (
            <div style={{ fontSize: 11, color: 'var(--cream-mute)', lineHeight: 1.7 }}>
              Nothing listed yet. Your broker&apos;s holdings page has each stock&apos;s quantity and average price; a fund&apos;s
              statement (or CAS from CAMS/KFintech) has the units and the amount invested.
            </div>
          ) : (
            <>
              <div className="bn bn-gold">{rupees(t.whole)}</div>
              <div style={note}>Holdings {rupees(t.value)} plus cash {rupees(t.cash)}.</div>
              <div className="stat-r" style={{ marginTop: 10 }}><span className="sl">Put in</span><span className="sv" style={mono}>{rupees(t.invested)}</span></div>
              <div className="stat-r">
                <span className="sl">Gain so far</span>
                <span className="sv" style={{ ...mono, color: tone(t.gain) }}>{signed(t.gain)}{t.gainPct != null && ` (${t.gainPct >= 0 ? '+' : ''}${t.gainPct.toFixed(1)}%)`}</span>
              </div>
              <div style={note}>
                A gain is only on paper until you sell, and is taxed then. Over a year or more, compare it with what a fixed deposit
                (about 7% a year) or NIFTY 50 did over the same time; over a few months, prices swing too much for it to mean much.
              </div>
              {t.missing.length > 0 && <div style={{ ...note, color: 'var(--red)' }}>No price or NAV yet for {t.missing.join(', ')}: left out of these figures.</div>}
            </>
          )}
        </div>
      </div>

      {rs.length > 0 && (
        <div className="card" style={{ marginBottom: 12, overflowX: 'auto' }}>
          <div className="ct">Each holding</div>
          <table className="tbl">
            <thead><tr><th>Holding</th><th>Put in</th><th>{late ? 'Worth' : 'Worth now'}</th><th>Gain</th><th>Weight</th><th /></tr></thead>
            <tbody>
              {rs.map(r => (
                <tr key={r.id}>
                  <td>
                    <div style={{ color: 'var(--cream)' }}>{r.kind === 'stock' ? <strong style={mono}>{r.key}</strong> : r.label}</div>
                    <div style={{ fontSize: 9.5, color: 'var(--cream-mute)' }}>
                      {r.kind === 'stock' ? `${r.label}${r.sector ? ` · ${r.sector}` : ''}` : r.kind === 'etf' ? `${r.key} · ETF · units × market price` : `${funds[Number(r.key)]?.category ?? 'Mutual fund'}${r.fromNav ? ' · units × latest NAV' : ' · value entered'}`}
                    </div>
                  </td>
                  <td style={mono}>{rupees(r.invested)}</td>
                  <td style={mono}>{r.value == null ? '—' : rupees(r.value)}</td>
                  <td style={{ ...mono, color: tone(r.gain) }}>{r.gain == null ? '—' : `${signed(r.gain)}${r.gainPct != null ? ` (${r.gainPct.toFixed(1)}%)` : ''}`}</td>
                  <td style={mono}>{share(r.weight)}</td>
                  <td><button className="btn-ghost" style={{ fontSize: 9, padding: '2px 8px' }} onClick={() => update(removeHolding(s, r.id))} aria-label={`Remove ${r.label}`}>Remove</button></td>
                </tr>
              ))}
              {s.cash > 0 && <tr><td>Cash</td><td /><td style={mono}>{rupees(s.cash)}</td><td /><td style={mono}>{share(t.whole ? s.cash / t.whole : null)}</td><td /></tr>}
            </tbody>
          </table>
          <div style={note}>Weight: each holding&apos;s share of everything listed here, cash included.</div>
        </div>
      )}

      {t.whole > 0 && (
        <div className="g2" style={{ alignItems: 'start', marginBottom: 12 }}>
          <div className="card">
            <div className="ct">How much rides on one holding</div>
            <div className="stat-r"><span className="sl">Biggest position</span><span className="sv" style={mono}>{c.biggest ? `${c.biggest.kind === 'stock' ? c.biggest.key : c.biggest.label} · ${share(c.biggest.weight)}` : '—'}</span></div>
            <div className="stat-r"><span className="sl">Three largest together</span><span className="sv" style={mono}>{share(c.top3)}</span></div>
            <div style={note}>
              A large share in one diversified fund is normal: the fund itself holds dozens of companies. A large share in one
              company is different, so the ranges below look at single stocks.
            </div>
            {c.biggestStock && (
              <>
                <div className="stat-r" style={{ marginTop: 8 }}>
                  <span className="sl">Biggest stock: {c.biggestStock.key} · <span style={mono}>{share(c.biggestStock.weight)}</span></span>
                  <span className={PILL[level(c.biggestStock.weight ?? 0, LIMITS.stock)].cls}>{PILL[level(c.biggestStock.weight ?? 0, LIMITS.stock)].label}</span>
                </div>
                <div style={note}>
                  Healthy: under {LIMITS.stock.ok * 100}% in any one company, so even a halving costs the whole less than 5%. Over{' '}
                  {LIMITS.stock.high * 100}%, one bad year in that company can set the whole portfolio back.
                </div>
                <div className="stat-r" style={{ marginTop: 8 }}>
                  <span className="sl">Three largest stocks · <span style={mono}>{share(c.top3Stocks)}</span></span>
                  <span className={PILL[level(c.top3Stocks, LIMITS.top3Stocks)].cls}>{PILL[level(c.top3Stocks, LIMITS.top3Stocks)].label}</span>
                </div>
                <div style={note}>Healthy: under {LIMITS.top3Stocks.ok * 100}%. Above {LIMITS.top3Stocks.high * 100}%, three companies decide most of the result.</div>
              </>
            )}
          </div>

          <div className="card">
            <div className="ct">Sectors, through direct stocks</div>
            {sectors.length === 0 ? (
              <div style={note}>No direct stocks listed.</div>
            ) : sectors.map(x => {
              const l = level(x.share, LIMITS.sector);
              return (
                <div key={x.sector} style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11 }}>
                    <span>{x.sector} <span style={{ color: 'var(--cream-mute)', fontSize: 9.5 }}>{x.symbols.join(', ')}</span></span>
                    <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><span style={mono}>{share(x.share)}</span>{l !== 'ok' && <span className={PILL[l].cls}>{PILL[l].label}</span>}</span>
                  </div>
                  <div style={{ height: 5, background: 'var(--s2)', borderRadius: 3, marginTop: 3 }}>
                    <div style={{ width: `${Math.min(100, x.share * 100)}%`, height: '100%', background: 'var(--gold)', borderRadius: 3 }} />
                  </div>
                </div>
              );
            })}
            <div style={note}>
              Share of everything listed. Healthy: under {LIMITS.sector.ok * 100}% in one sector; companies in the same sector
              tend to fall together when that sector has a bad year. Funds&apos; own holdings aren&apos;t counted here.
            </div>
          </div>
        </div>
      )}

      {t.whole > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="ct">Shares, bonds and gold</div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 10.5, color: 'var(--cream-dim)', marginBottom: 10 }}>
            <span>Stocks <span style={mono}>{rupees(m.stocks)}</span></span>
            <span>Equity funds <span style={mono}>{rupees(m.equityFunds)}</span></span>
            <span>Debt funds <span style={mono}>{rupees(m.debtFunds)}</span></span>
            {m.gold > 0 && <span>Gold <span style={mono}>{rupees(m.gold)}</span></span>}
            <span>Cash <span style={mono}>{rupees(m.cash)}</span></span>
          </div>
          {!profile || !target ? (
            <div style={note}>
              The mix that suits you depends on how long the money can stay invested and how much risk you can live with.{' '}
              <Link href="/profile" style={{ color: 'var(--gold)' }}>Save an investment profile</Link> to compare yours with the goal planner&apos;s mix.
            </div>
          ) : (
            <>
              <div style={{ ...note, marginBottom: 8 }}>
                Your profile ({RULES[profile.risk].label.toLowerCase()}, {HORIZONS.find(h => h.id === profile.horizon)?.label}): the goal
                planner suggests {Math.round(target.equity * 100)}% in shares, {Math.round(target.debt * 100)}% in bonds and cash
                and {Math.round(target.gold * 100)}% in gold.{profile.horizon === '5y' && ' "5+ years" is read as five to seven; a longer horizon allows more in shares.'}
              </div>
              {gaps.map(g => (
                <div key={g.part} className="stat-r">
                  <span className="sl">{g.part === 'equity' ? 'Shares' : g.part === 'debt' ? 'Bonds and cash' : 'Gold'}</span>
                  <span className="sv" style={{ ...mono, display: 'flex', gap: 8, alignItems: 'center' }}>
                    {share(g.share)} vs {share(g.target)} · {signed(g.diff)}
                    <span className={g.level === 'ok' ? PILL.ok.cls : g.level === 'watch' ? PILL.watch.cls : PILL.high.cls}>
                      {g.level === 'ok' ? 'Close' : g.diff > 0 ? 'More than the mix' : 'Less than the mix'}
                    </span>
                  </span>
                </div>
              ))}
              <div style={note}>
                Within {LIMITS.mix.ok * 100} points of the mix is close enough. People usually move towards a mix by pointing new
                money (SIPs) at the part that is short rather than selling, since selling can mean tax and exit loads. Funds
                that hold both shares and bonds are split by SEBI&apos;s limits for their category.
              </div>
            </>
          )}
        </div>
      )}

      {s.holdings.some(h => h.kind === 'stock') && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="ct">Each stock on the site&apos;s checks</div>
          <div style={note}>
            {profile ? 'Whether it passes the screens for your profile, and' : <>With a <Link href="/profile" style={{ color: 'var(--gold)' }}>saved profile</Link>, whether it passes your screens; and</>}
            {' '}the Before-you-buy checks, with the ones worth a look spelled out.
          </div>
          {s.holdings.flatMap(h => (h.kind === 'stock' ? [<StockCheck key={h.id} symbol={h.symbol} quote={quotes[h.symbol]} profile={profile} />] : []))}
        </div>
      )}

      {s.holdings.some(h => h.kind === 'fund') && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="ct">Each fund on the goal planner&apos;s checks</div>
          {s.holdings.flatMap(h => {
            if (h.kind !== 'fund') return [];
            const q = funds[h.code];
            return [q ? <FundCheck key={h.id} quote={q} /> : <div key={h.id} style={note}>{h.name}: loading…</div>];
          })}
          <div style={note}>Past returns don&apos;t promise future ones. Costs (expense ratios) aren&apos;t compared yet.</div>
        </div>
      )}

      <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.6 }}>
        Educational only, not investment advice. StockSense is not a SEBI-registered adviser.
      </div>
    </div>
  );
}
