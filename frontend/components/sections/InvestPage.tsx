'use client';
// Invest an amount: what to do with a sum, once or every month, for a horizon and a risk level. The
// emergency fund first, then the goal planner's mix spread over real funds that pass the checks, and
// direct stocks sized to the amount once it is large enough. Rules in lib/invest.ts, lib/goals.ts,
// lib/funds.ts and lib/profile.ts; nothing here is advice to buy.
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Page } from '@/lib/types';
import { api, fmtRupees, type StockOut } from '@/lib/api';
import { badOff, categories, directShare, growthPath, heldMix, mix, RATES, reaches, type Risk } from '@/lib/goals';
import { FUND_QUERIES, pickFunds, rule, type Pick } from '@/lib/funds';
import { loadFunds } from '@/lib/fundLoader';
import { groupOf } from '@/lib/groups';
import { defaultProfile, pick, queries, RISKS, RULES, sizing, type Profile } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { useGoals } from '@/lib/goalsStore';
import {
  allocate, choose, effectiveMix, EMERGENCY_MONTHS, fullSplitFrom, horizonFor, stockRhythm, yearsFor,
  type Asset, type Mode, type Slice,
} from '@/lib/invest';
import { charges } from '@/lib/paper';
import { todayInIndia } from '@/lib/rules';
import { practiceHref } from '@/lib/checklist';
import { companyHref } from '@/lib/company';
import { useLate } from '@/lib/pricesAsOfStore';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const COLORS: Record<Asset, string> = {
  emergency: 'var(--green)', equity: 'var(--gold)', both: 'var(--gold)', stocks: '#e8d9a8', debt: 'var(--blue, #5b8def)', gold: '#d9b44a',
};
const PRESETS: Record<Mode, number[]> = { once: [25_000, 100_000, 500_000], monthly: [1_000, 5_000, 10_000, 25_000] };
const short = (v: number) => (v >= 100_000 ? `₹${v / 100_000}L` : `₹${v / 1_000}K`);

interface Form { amount?: number; mode?: Mode; years?: number; ready?: boolean; expenses?: number; setAside?: number; debt?: boolean }

function Num({ label, value, onChange, step = 1_000, min = 0, max }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number;
}) {
  return (
    <label style={{ display: 'block' }}>
      <div className="field-label">{label}</div>
      <input className="fi" type="number" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Math.max(min, Number(e.target.value) || 0))} />
    </label>
  );
}

function YesNo({ value, onChange, yes = 'Yes', no = 'Not yet' }: { value: boolean | undefined; onChange: (v: boolean) => void; yes?: string; no?: string }) {
  return (
    <div className="seg-row">
      <button className={`seg-btn${value === true ? ' active' : ''}`} onClick={() => onChange(true)}>{yes}</button>
      <button className={`seg-btn${value === false ? ' active' : ''}`} onClick={() => onChange(false)}>{no}</button>
    </div>
  );
}

/** The fund that passes the checks for one part of the plan, and its minimum. */
function FundChoice({ kind, amount, mode }: { kind: string; amount: number; mode: Mode }) {
  const q = FUND_QUERIES[kind];
  const [loaded, setLoaded] = useState<{ kind: string; picks: Pick[] | null } | null>(null);

  useEffect(() => {
    if (!q) return;
    let alive = true;
    loadFunds(q).then(f => { if (alive) setLoaded({ kind, picks: f ? pickFunds(f, q) : null }); });
    return () => { alive = false; };
  }, [q, kind]);

  if (!q) return null;
  const picks = loaded?.kind === kind ? loaded.picks : undefined;
  if (picks === undefined) return <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6 }}>Finding funds that pass the checks…</div>;
  if (picks === null) return <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 6 }}>Fund data can&apos;t be reached right now.</div>;
  const c = choose(picks, amount);
  if (!c) return <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6 }}>No fund of this kind has enough history yet.</div>;
  const f = c.pick.fund;
  const others = picks.filter(p => p.fund.code !== f.code);
  return (
    <div style={{ marginTop: 8, background: 'var(--s2)', borderRadius: 5, padding: '8px 10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 11 }}>
        <strong style={{ color: 'var(--cream)' }}>{f.name}</strong>
        <span style={{ ...mono, color: 'var(--cream-dim)', fontSize: 10 }}>
          3y {f.return_3y == null ? '—' : `${f.return_3y.toFixed(1)}%`} a year
        </span>
      </div>
      <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 3, lineHeight: 1.55 }}>
        Passes because: {c.pick.reason}.
        {f.min_investment != null && <> Minimum first investment {rupees(f.min_investment)}.</>}
      </div>
      {c.belowMin && (
        <div style={{ fontSize: 9.5, color: 'var(--gold)', marginTop: 3, lineHeight: 1.55 }}>
          {mode === 'monthly'
            ? 'This part is below the fund\'s minimum first investment; many funds take SIPs from ₹100 to ₹500 a month, so check its SIP minimum.'
            : 'This part is below every listed fund\'s minimum; it can wait and be added with your next amount.'}
        </div>
      )}
      {others.length > 0 && (
        <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 4, lineHeight: 1.5 }}>
          Also passing: {others.map(o => o.fund.name).join(' · ')}. How they were chosen: {rule(q)}
        </div>
      )}
    </div>
  );
}

/** Stocks for the direct part, sized to it: all at once, or one every few months. */
function StockPart({ amount, mode, risk, years, sectors }: { amount: number; mode: Mode; risk: Risk; years: number; sectors: string[] }) {
  const late = useLate();
  const rhythm = mode === 'monthly' ? stockRhythm(amount) : null;
  const capital = rhythm ? rhythm.perBuy * RULES[risk].holdings : amount;
  const sectorKey = sectors.join(',');
  const p: Profile = useMemo(
    () => ({ version: 1, capital, horizon: horizonFor(years), risk, sectors: sectorKey ? sectorKey.split(',') : [] }),
    [capital, years, risk, sectorKey],
  );
  const key = JSON.stringify(queries(p));
  const [rows, setRows] = useState<{ key: string; results: StockOut[]; failed: boolean } | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(queries(p).map(q => api.screen(q, ctl.signal))).then(pages => {
      if (ctl.signal.aborted) return;
      setRows({ key, results: pages.flatMap(pg => pg?.results ?? []), failed: pages.every(pg => pg === null) });
    });
    return () => ctl.abort();
  }, [key, p]);

  const { holdings, perStock } = sizing(p);
  const matches = rows?.key === key ? pick(rows.results, p, holdings, { groupOf }) : null;
  const bought = (matches ?? []).filter(m => m.shares > 0 && m.stock.price);
  const cost = bought.reduce((a, m) => a + m.shares * (m.stock.price ?? 0), 0);
  const fees = bought.reduce((a, m) => a + charges('BUY', m.shares * (m.stock.price ?? 0), todayInIndia()).total, 0);

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.6 }}>
        {rhythm
          ? <>Put <span style={mono}>{rupees(amount)}</span> a month aside; every {rhythm.every === 1 ? 'month' : `${rhythm.every} months`} buy
            about <span style={mono}>{rupees(rhythm.perBuy)}</span> of the next stock on this list, until you hold {holdings}. Smaller buys lose too much to charges.</>
          : <>About <span style={mono}>{rupees(perStock)}</span> in each of {holdings} stocks, so no single company can sink the plan.</>}
      </div>
      {matches === null && !rows?.failed && <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6 }}>Screening stocks for your profile…</div>}
      {rows?.key === key && rows.failed && <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 6 }}>The screener can&apos;t be reached right now.</div>}
      {matches && matches.length === 0 && !rows?.failed && (
        <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6 }}>Nothing passes every check{late ? '' : ' today'}; this part can go to the index fund until something does.</div>
      )}
      {matches && matches.length > 0 && (
        <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
          {matches.map(({ stock: s, shares, reasons }) => (
            <div key={s.symbol} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center', background: 'var(--s2)', borderRadius: 5, padding: '6px 10px' }}>
              <div style={{ minWidth: 0 }}>
                <Link href={companyHref(s.symbol)} style={{ color: 'var(--cream)', fontWeight: 700, fontSize: 11, textDecoration: 'none' }}>
                  {s.name ?? s.symbol}
                </Link>
                <span style={{ ...mono, fontSize: 9, color: 'var(--gold)', marginLeft: 6 }}>{s.symbol}</span>
                <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.5 }}>
                  {s.sector_label ?? s.sector ?? ''}{reasons.length ? ` · ${reasons.join(' · ')}` : ''}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 10, ...mono, color: 'var(--cream-dim)' }}>
                {shares > 0 ? `${shares} × ${fmtRupees(s.price, 0)}` : `1 share ${fmtRupees(s.price, 0)}`}
                <div>
                  <Link href={practiceHref(s.symbol, shares > 0 ? shares : null)} style={{ color: 'var(--gold)', fontSize: 9, textDecoration: 'none' }}>Practise ↗</Link>
                </div>
              </div>
            </div>
          ))}
          {bought.length > 0 && (
            <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.6 }}>
              {rhythm ? 'One buy of each' : 'All of these'} comes to <span style={mono}>{rupees(cost)}</span>, plus about{' '}
              <span style={mono}>{fmtRupees(fees, 0)}</span> in taxes and exchange charges (STT, stamp duty) with a zero-brokerage
              broker. Whole shares only, so a little stays as cash. These pass the profile&apos;s checks; they are not tips.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SliceCard({ s, mode, risk, years, sectors }: { s: Slice; mode: Mode; risk: Risk; years: number; sectors: string[] }) {
  return (
    <div style={{ borderLeft: `2px solid ${COLORS[s.asset]}`, paddingLeft: 10, marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 12, color: 'var(--cream)' }}>{s.kind}</strong>
        <span style={{ ...mono, color: COLORS[s.asset], fontSize: 13, fontWeight: 600 }}>
          {rupees(s.amount)}{mode === 'monthly' ? <span style={{ fontSize: 9.5, color: 'var(--cream-mute)' }}> a month</span> : null}
        </span>
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.55, marginTop: 2 }}>{s.why}</div>
      {s.merged.length > 0 && (
        <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 3, lineHeight: 1.5 }}>
          Includes what would have gone to {s.merged.join(', ')}: too small to be worth a separate fund at this amount.
        </div>
      )}
      {s.asset === 'stocks'
        ? <StockPart amount={s.amount} mode={mode} risk={risk} years={years} sectors={sectors} />
        : <FundChoice kind={s.kind} amount={s.amount} mode={mode} />}
    </div>
  );
}

export function InvestPage({ onNav }: { onNav: (p: Page) => void }) {
  const { profile, update: setProfile } = useProfile();
  const { state: goals } = useGoals();
  const [form, setForm] = useState<Form>({});
  const set = (patch: Form) => setForm(f => ({ ...f, ...patch }));

  const saved = goals?.goals.find(g => g.kind === 'emergency');
  const mode: Mode = form.mode ?? 'once';
  const amount = form.amount ?? (mode === 'once' ? profile?.capital ?? 100_000 : 10_000);
  const years = Math.min(40, Math.max(1, Math.round(form.years ?? (profile ? yearsFor(profile.horizon) : 7))));
  const risk: Risk = profile?.risk ?? 'moderate';
  const setRisk = (r: Risk) => setProfile({ ...(profile ?? defaultProfile()), risk: r });
  const ready = form.ready ?? (saved ? saved.saved >= saved.target : undefined);
  const expenses = form.expenses ?? (saved ? Math.round(saved.target / EMERGENCY_MONTHS) : 30_000);
  const setAside = form.setAside ?? saved?.saved ?? 0;
  const gap = ready === false ? Math.max(0, EMERGENCY_MONTHS * expenses - setAside) : 0;

  const m = mix(years, risk);
  const kinds = categories(years, risk);
  const base = { mode, mix: m, kinds, amount, emergencyGap: gap };
  const first = allocate({ ...base, stocksShare: 0 });
  const invested = amount - (first.slices.find(s => s.asset === 'emergency')?.amount ?? 0);
  const share = directShare(years, risk, mode === 'once' ? invested * m.equity : 0, mode === 'monthly' ? invested * m.equity : 0);
  const { slices, emergencyMonths } = share > 0 ? allocate({ ...base, stocksShare: share }) : first;
  const all = effectiveMix(slices);
  const held = effectiveMix(slices.filter(s => s.asset !== 'emergency'));
  const splitFrom = fullSplitFrom({ mode, mix: m, kinds, stocksShare: share });
  const shifted = invested > 0 && Math.abs(held.equity - m.equity) >= 0.05;
  const per = mode === 'monthly' ? ' a month' : '';
  const aside = amount > 0 ? slices.filter(s => s.asset === 'emergency').reduce((a, s) => a + s.amount, 0) / amount : 0;
  const grow = (badly: boolean) => reaches(mode === 'monthly' ? amount : 0, mode === 'once' ? amount : 0, growthPath(Math.round(years * 12), heldMix(all, aside, years, risk), badly ? { off: badOff } : undefined));
  const value = grow(false), valueLow = grow(true);
  const putIn = mode === 'monthly' ? amount * 12 * years : amount;
  const parts = (['emergency', 'equity', 'stocks', 'debt', 'gold'] as const)
    .map(a => [a, slices.filter(s => s.asset === a).reduce((x, s) => x + s.amount, 0)] as const)
    .filter(([, v]) => v > 0);

  return (
    <div>
      <div className="card card-gold" style={{ marginBottom: 14 }}>
        <div className="ct" style={{ color: 'var(--gold)' }}>What to do with an amount</div>
        <div style={{ fontSize: 11.5, color: 'var(--cream-dim)', lineHeight: 1.7 }}>
          Say how much you have and when you might need it. You&apos;ll see how to split it between an emergency fund,
          shares, bonds and gold, the real funds that pass transparent checks for each part, and, once the amount is large
          enough, stocks that fit your profile with how many shares to buy. Every pick shows why it is there.
        </div>
      </div>

      <div className="g2" style={{ alignItems: 'start' }}>
        <div>
          <div className="profile-step">
            <div className="ps-num">1</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>How much</div>
            <div className="seg-row" style={{ marginBottom: 10 }}>
              <button className={`seg-btn${mode === 'once' ? ' active' : ''}`} onClick={() => set({ mode: 'once', amount: undefined })}>One time</button>
              <button className={`seg-btn${mode === 'monthly' ? ' active' : ''}`} onClick={() => set({ mode: 'monthly', amount: undefined })}>Every month</button>
            </div>
            <Num label={mode === 'once' ? 'Amount (₹)' : 'Every month (₹)'} value={amount} onChange={v => set({ amount: v })} step={mode === 'once' ? 5_000 : 500} />
            <div className="seg-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              {PRESETS[mode].map(v => (
                <button key={v} className={`seg-btn${v === amount ? ' active' : ''}`} onClick={() => set({ amount: v })}>{short(v)}</button>
              ))}
            </div>
          </div>

          <div className="profile-step">
            <div className="ps-num">2</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>When you might need it</div>
            <Num label="Years from now" value={years} onChange={v => set({ years: v })} step={1} min={1} max={40} />
            <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6, lineHeight: 1.6 }}>
              Money needed within three years stays out of shares: they can fall by a third and take years to recover.
            </div>
          </div>

          <div className="profile-step">
            <div className="ps-num">3</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Risk you can live with</div>
            <div className="seg-row">
              {RISKS.map(r => <button key={r} className={`seg-btn${r === risk ? ' active' : ''}`} onClick={() => setRisk(r)}>{title(r)}</button>)}
            </div>
            <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 6 }}>Saved to your investment profile.</div>
          </div>

          <div className="profile-step">
            <div className="ps-num">4</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Two questions first</div>
            <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', marginBottom: 6 }}>
              Do you have {EMERGENCY_MONTHS} months of expenses set aside where you can reach them in a day?
            </div>
            <YesNo value={ready} onChange={v => set({ ready: v })} />
            {ready === false && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
                <Num label="Monthly expenses (₹)" value={expenses} onChange={v => set({ expenses: v })} />
                <Num label="Already set aside (₹)" value={setAside} onChange={v => set({ setAside: v })} step={5_000} />
              </div>
            )}
            <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', margin: '12px 0 6px' }}>
              Do you owe anything on a credit card or a personal loan?
            </div>
            <YesNo value={form.debt} onChange={v => set({ debt: v })} no="No" />
          </div>
        </div>

        <div>
          {form.debt && (
            <div className="nudge" style={{ marginBottom: 10 }}>
              Pay that off first if you can. Credit cards often charge 36–42% a year and personal loans 11–24%; clearing them
              earns that rate with no risk, more than shares have returned on average. The plan below is for after that.
            </div>
          )}
          {ready === undefined && (
            <div className="nudge" style={{ marginBottom: 10 }}>
              Answer the emergency fund question on the left: if you don&apos;t have one yet, it comes before everything below.
            </div>
          )}

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="ct">Your plan for {rupees(amount)}{per}</div>
            {amount <= 0 ? (
              <div style={{ fontSize: 11, color: 'var(--cream-mute)' }}>Enter an amount to see a plan.</div>
            ) : (
              <>
                <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', margin: '4px 0 6px' }} aria-hidden>
                  {parts.map(([a, v]) => <div key={a} style={{ width: `${(v / amount) * 100}%`, background: COLORS[a] }} />)}
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 10, color: 'var(--cream-dim)', flexWrap: 'wrap', marginBottom: 14 }}>
                  {parts.map(([a, v]) => (
                    <span key={a}><span style={{ color: COLORS[a] }}>■</span> {a === 'emergency' ? 'Emergency fund' : a === 'stocks' ? 'Direct stocks' : title(a)} {pct(v / amount)}</span>
                  ))}
                </div>
                {emergencyMonths != null && (
                  <div className="nudge" style={{ marginBottom: 12 }}>
                    At this rate the emergency fund is full in about {emergencyMonths} month{emergencyMonths === 1 ? '' : 's'}; then the whole{' '}
                    {rupees(amount)} a month follows the rest of the plan.
                  </div>
                )}
                {slices.map(s => <SliceCard key={s.kind} s={s} mode={mode} risk={risk} years={years} sectors={profile?.sectors ?? []} />)}
                {shifted && (
                  <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6 }}>
                    For {years} year{years === 1 ? '' : 's'} at {risk} risk the planner aims for {pct(m.equity)} in shares; at this amount the plan
                    holds {pct(held.equity)}, because smaller parts aren&apos;t worth a separate fund. From about{' '}
                    <span style={mono}>{rupees(splitFrom)}</span>{per} every part stands on its own.
                  </div>
                )}
              </>
            )}
          </div>

          {amount > 0 && (
            <div className="card" style={{ marginBottom: 12 }}>
              <div className="ct">What it could grow to</div>
              <div style={{ fontSize: 10, color: 'var(--cream-mute)' }}>In {years} year{years === 1 ? '' : 's'}, at planning rates</div>
              <div className="bn bn-gold">{rupees(value)}</div>
              <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7 }}>
                {rupees(valueLow)} in a bad stretch. You would have put in{' '}
                <span style={mono}>{rupees(putIn)}</span>. Planning rates are {pct(RATES.equity)} a year for shares,{' '}
                {pct(RATES.debt)} for bonds and {pct(RATES.gold)} for gold: rough long-run figures, not forecasts, before tax. The move from shares to bonds as the date nears is counted.
              </div>
            </div>
          )}

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="ct">Then, step by step</div>
            <ol style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.8, paddingLeft: 16, margin: 0 }}>
              <li>Have your PAN and bank account ready and finish KYC once; it covers every fund house.</li>
              <li>Buy the <strong>direct</strong> plan of each fund (the fund house&apos;s own site, MF Central, or any app&apos;s direct option): same fund, lower yearly cost.</li>
              <li>{mode === 'monthly' ? 'Set each fund\'s SIP to its amount on a date just after your salary arrives.' : 'If markets worry you, put a large one-time amount in over 6 to 12 monthly instalments instead.'}</li>
              <li>For direct stocks you need a demat and trading account; practise the buys in Paper Trading first.</li>
              <li>Look again once a year, not every day: move money back to the plan&apos;s split if one part has grown far ahead.</li>
            </ol>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <button className="btn-ghost" style={{ fontSize: 10, padding: '4px 10px' }} onClick={() => onNav('course')}>New to this? Start the course →</button>
              <button className="btn-ghost" style={{ fontSize: 10, padding: '4px 10px' }} onClick={() => onNav('goals')}>Plan for a goal →</button>
            </div>
          </div>

          <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.6 }}>
            This page applies the same transparent checks to everyone with these answers; it is education, not investment
            advice, and StockSense is not a SEBI-registered adviser. Past returns don&apos;t promise future ones.
          </div>
        </div>
      </div>
    </div>
  );
}
