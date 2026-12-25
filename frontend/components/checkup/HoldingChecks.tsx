'use client';
// Per-holding checks for the check-up, reusing the site's own rules: the profile's stock screens
// (lib/profile.ts), the Before-you-buy checklist (lib/checklist.ts) and the goal planner's fund rules
// (lib/funds.ts). They say what to look at; they never say to buy or sell.
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { api, fmtCrore, type StockOut } from '@/lib/api';
import { checklist, tally, type Check } from '@/lib/checklist';
import { fundKind, fundVerdict, type FundQuote, type FundVerdict } from '@/lib/checkup';
import { FUND_QUERIES, MIN_PERIODS, pickFunds, rule, SHOW, type Fund, type FundQuery } from '@/lib/funds';
import { onOtherDay } from '@/lib/pricesAsOfStore';
import { fits, LENDERS, reasons, RULES, type Profile } from '@/lib/profile';
import { companyHref } from '@/lib/company';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const small = { fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.6 } as const;

// Four requests per company, a few companies at a time, each loaded once per page view.
let active = 0;
const waiting: (() => void)[] = [];
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => { active++; fn().then(resolve, reject).finally(() => { active--; waiting.shift()?.(); }); };
    if (active < 3) run(); else waiting.push(run);
  });
}
const checks = new Map<string, Promise<Check[] | null>>();
onOtherDay(() => checks.clear());
function loadChecks(symbol: string): Promise<Check[] | null> {
  if (!checks.has(symbol)) {
    const p = throttled(async () => {
      const d = await api.stock(symbol);
      if (!d) return null;
      const [fin, holders, events] = await Promise.all([
        d.available.financials ? api.financials(symbol) : null,
        d.available.holders ? api.holders(symbol) : null,
        d.available.events ? api.events(symbol) : null,
      ]);
      return checklist({ stock: d.stock, score: d.score, fin, holders, events, lender: !!d.stock.sector && LENDERS.has(d.stock.sector) });
    });
    p.then(r => { if (r === null) checks.delete(symbol); });
    checks.set(symbol, p);
  }
  return checks.get(symbol)!;
}

const peers = new Map<string, Promise<Fund[] | null>>();
function loadPeers(q: FundQuery): Promise<Fund[] | null> {
  const key = `${q.category}|${q.tracks ?? ''}`;
  if (!peers.has(key)) {
    const p = api.mfFunds({ category: q.category, tracks: q.tracks, sort: 'return_3y', order: 'desc', limit: 200 }).then(r => r?.funds ?? null);
    p.then(r => { if (r === null) peers.delete(key); });
    peers.set(key, p);
  }
  return peers.get(key)!;
}

export function StockCheck({ symbol, quote, profile }: { symbol: string; quote: StockOut | undefined; profile: Profile | null }) {
  const [list, setList] = useState<Check[] | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    loadChecks(symbol).then(r => { if (alive) setList(r); });
    return () => { alive = false; };
  }, [symbol]);

  const r = profile ? RULES[profile.risk] : null;
  const fit = quote && profile ? fits(quote, profile) : null;
  const good = quote ? reasons(quote) : [];
  const t = list ? tally(list) : null;
  const flagged = list?.filter(c => c.status === 'fail' || c.status === 'watch') ?? [];

  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid rgba(201,168,76,0.06)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <strong style={{ ...mono, color: 'var(--cream)' }}>{symbol}</strong>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {fit != null && <span className={fit ? 'pill pill-g' : 'pill pill-gold'}>{fit ? 'Fits your profile' : 'Outside your profile\'s screens'}</span>}
          {t && <span style={{ ...mono, fontSize: 10 }}>
            <span style={{ color: 'var(--green)' }}>{t.pass} pass</span> · <span style={{ color: 'var(--gold)' }}>{t.watch} watch</span> · <span style={{ color: 'var(--red)' }}>{t.fail} fail</span>
          </span>}
        </span>
      </div>
      {r && quote && (
        <div style={{ ...small, marginTop: 4 }}>
          {r.label} screens: score {quote.score ?? '—'} (needs {r.minScore}+) · size {fmtCrore(quote.market_cap)} (needs {fmtCrore(r.minCap)}+)
          {r.maxDe != null && !(quote.sector && LENDERS.has(quote.sector)) && <> · D/E {quote.de?.toFixed(2) ?? '—'} (needs {r.maxDe} or less)</>}
          {profile && profile.sectors.length > 0 && <> · your sectors only</>}
          {good.length > 0 && <><br />Strengths: {good.join(' · ')}</>}
        </div>
      )}
      {list === undefined && <div style={{ ...small, color: 'var(--cream-mute)' }}>Running the Before-you-buy checks…</div>}
      {list === null && <div style={{ ...small, color: 'var(--cream-mute)' }}>Company data isn&apos;t available for the Before-you-buy checks.</div>}
      {flagged.map(c => (
        <div key={c.id} style={{ ...small, marginTop: 4, borderLeft: `2px solid ${c.status === 'fail' ? 'var(--red)' : 'var(--gold)'}`, paddingLeft: 8 }}>
          <strong style={{ color: 'var(--cream)' }}>{c.question}</strong> {c.reason}
        </div>
      ))}
      {list && (
        <Link href={companyHref(symbol, 'checklist')} style={{ fontSize: 10, color: 'var(--gold)' }}>All seven checks →</Link>
      )}
    </div>
  );
}

export function FundCheck({ quote }: { quote: FundQuote }) {
  const kind = fundKind(quote, FUND_QUERIES);
  const [verdict, setVerdict] = useState<FundVerdict | null | undefined>(undefined);
  useEffect(() => {
    if (!kind) return;
    let alive = true;
    loadPeers(kind.query).then(list => {
      if (!alive) return;
      const all = [...(list ?? []).filter(f => f.code !== quote.code), quote];
      setVerdict(fundVerdict(quote, kind, pickFunds(all, kind.query, all.length), SHOW, MIN_PERIODS));
    });
    return () => { alive = false; };
    // kind is derived from quote
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote]);

  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid rgba(201,168,76,0.06)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <strong style={{ color: 'var(--cream)', fontSize: 11.5 }}>{quote.name}</strong>
        {verdict && <span className={verdict.passes ? 'pill pill-g' : 'pill pill-gold'}>{verdict.passes ? (verdict.listed ? 'Passes · planner lists it' : 'Passes') : 'Doesn\'t pass yet'}</span>}
      </div>
      <div style={{ ...small, marginTop: 4 }}>
        {quote.category}
        {quote.rolling_3y_beat_pct != null && <> · ahead of its category&apos;s typical fund in <span style={mono}>{quote.rolling_3y_beat_pct.toFixed(0)}%</span> of 3-year periods (over 50% means more often ahead than behind)</>}
      </div>
      {!kind && (
        <div style={{ ...small, marginTop: 4 }}>
          {quote.category === 'Sectoral/Thematic'
            ? 'A sector or theme fund bets on one part of the economy, so comparing it with funds betting on other themes says little. Worth knowing how large a slice it is.'
            : 'There is no like-for-like rule for this kind of fund yet: its factsheet shows what it holds and what it costs.'}
        </div>
      )}
      {kind && verdict === undefined && <div style={{ ...small, color: 'var(--cream-mute)' }}>Comparing with its category…</div>}
      {verdict && <div style={{ ...small, marginTop: 4 }}>{verdict.why}</div>}
      {kind && <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 3 }}>How it&apos;s judged: {rule(kind.query)}</div>}
    </div>
  );
}
