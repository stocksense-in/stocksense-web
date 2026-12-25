'use client';
// Goal-based planning: each goal's future cost, the monthly SIP that reaches it, a mix of equity,
// debt and gold by horizon and risk, and the kinds of fund that fit. Rules in lib/goals.ts.
import React from 'react';
import type { Page } from '@/lib/types';
import { fmtRupees } from '@/lib/api';
import { SipHistory } from '@/components/learn/SipHistory';
import {
  addGoal, categories, emptyState, INFLATION, KINDS, MAX_GOALS, plan, RATES, removeGoal, updateGoal,
  type Goal, type GoalsState, type Risk,
} from '@/lib/goals';
import { defaultProfile, RISKS } from '@/lib/profile';
import { useGoals } from '@/lib/goalsStore';
import { useProfile } from '@/lib/profileStore';
import { FundPicks } from '@/components/learn/FundPicks';

const mono = { fontFamily: 'var(--f-mono)' } as const;
const rupees = (v: number) => fmtRupees(Math.round(v), 0);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const COLORS = { equity: 'var(--gold)', debt: 'var(--blue, #5b8def)', gold: '#d9b44a' };

function Money({ label, value, onChange, step = 10_000 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label style={{ display: 'block' }}>
      <div className="field-label">{label}</div>
      <input className="fi" type="number" min={0} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>
  );
}

function GoalCard({ goal, risk, onChange, onRemove, onNav }: {
  goal: Goal; risk: Risk; onChange: (patch: Partial<Goal>) => void; onRemove: () => void; onNav: (p: Page) => void;
}) {
  const p = plan(goal, risk);
  const cats = categories(goal.years, risk, goal.kind);
  const parts = (['equity', 'debt', 'gold'] as const).filter(k => p.mix[k] > 0);
  const equitySip = p.sip * p.mix.equity;

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <input className="fi" value={goal.name} aria-label="Goal name" onChange={e => onChange({ name: e.target.value })}
          style={{ fontWeight: 700, fontSize: 13, flex: 1 }} />
        <button className="btn-ghost" style={{ fontSize: 10, padding: '4px 10px' }} onClick={onRemove} aria-label={`Remove ${goal.name}`}>Remove</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
        <Money label="Cost in today's ₹" value={goal.target} onChange={v => onChange({ target: v })} step={50_000} />
        <label style={{ display: 'block' }}>
          <div className="field-label">Years away</div>
          <input className="fi" type="number" min={1} max={50} value={goal.years} onChange={e => onChange({ years: Number(e.target.value) })} />
        </label>
        <Money label="Already saved" value={goal.saved} onChange={v => onChange({ saved: v })} />
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--cream-mute)' }}>Invest every month</div>
          <div className="bn bn-gold">{p.sip > 0 ? rupees(p.sip) : 'Nothing more'}</div>
        </div>
        <div style={{ fontSize: 10, color: 'var(--cream-mute)', textAlign: 'right', lineHeight: 1.6 }}>
          Costs <span style={{ color: 'var(--cream)', ...mono }}>{rupees(p.cost)}</span> in {goal.years} year{goal.years === 1 ? '' : 's'} at {pct(INFLATION)} inflation
          {p.sip > 0 && <><br />In a bad stretch: <span style={{ color: 'var(--cream)', ...mono }}>{rupees(p.sipIfBad)}</span> a month</>}
        </div>
      </div>

      {p.sip > 0 && (
        <>
          <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', margin: '12px 0 6px' }} aria-hidden>
            {parts.map(k => <div key={k} style={{ width: pct(p.mix[k]), background: COLORS[k] }} />)}
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 10, color: 'var(--cream-dim)', flexWrap: 'wrap', marginBottom: 10 }}>
            {parts.map(k => (
              <span key={k}><span style={{ color: COLORS[k] }}>■</span> {title(k)} {pct(p.mix[k])} · <span style={mono}>{rupees(p.sip * p.mix[k])}</span></span>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            {[...cats.equity.map(c => ['equity', c] as const), ...cats.debt.map(c => ['debt', c] as const), ...cats.gold.map(c => ['gold', c] as const)]
              .filter(([k]) => p.mix[k] > 0)
              .map(([k, c]) => (
                <div key={c.name} style={{ fontSize: 10.5, lineHeight: 1.5, color: 'var(--cream-dim)', borderLeft: `2px solid ${COLORS[k]}`, paddingLeft: 8 }}>
                  <strong style={{ color: 'var(--cream)' }}>{c.name}</strong> · {c.why}
                  <FundPicks kind={c.name} />
                </div>
              ))}
          </div>

          {p.directStocks > 0 && (
            <div className="nudge" style={{ marginTop: 10 }}>
              With a goal this long and this size, up to {pct(p.directStocks)} of the equity part (about{' '}
              <span style={mono}>{rupees(equitySip * p.directStocks)}</span> a month) could go into a few direct stocks instead of funds,
              if you want to learn to pick them.{' '}
              <button className="btn-ghost" style={{ fontSize: 9, padding: '2px 8px' }} onClick={() => onNav('premium')}>Stocks that fit your profile →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function GoalsPage({ onNav }: { onNav: (p: Page) => void }) {
  const { state, update } = useGoals();
  const { profile, update: setProfile } = useProfile();
  const s: GoalsState = state ?? emptyState();
  const risk: Risk = profile?.risk ?? 'moderate';
  const plans = s.goals.map(g => plan(g, risk));
  const total = plans.reduce((a, p) => a + p.sip, 0);
  const budget = s.monthlyBudget;
  const short = budget != null && total > budget;

  const setRisk = (r: Risk) => setProfile({ ...(profile ?? defaultProfile()), risk: r });

  return (
    <div>
      <div className="card card-gold" style={{ marginBottom: 14 }}>
        <div className="ct" style={{ color: 'var(--gold)' }}>Plan for what you&apos;re saving for</div>
        <div style={{ fontSize: 11.5, color: 'var(--cream-dim)', lineHeight: 1.7, marginBottom: 12 }}>
          Add each goal with what it costs today and when you need it. You&apos;ll see what it will cost then, how much to put
          in every month, how to split that between shares, bonds and gold, and which kinds of mutual fund fit. Money
          needed soon stays out of shares, because they can fall a third and take years to recover.
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <div className="field-label">Risk you can live with</div>
            <div className="seg-row">
              {RISKS.map(r => <button key={r} className={`seg-btn${r === risk ? ' active' : ''}`} onClick={() => setRisk(r)}>{title(r)}</button>)}
            </div>
          </div>
          <div style={{ width: 200 }}>
            <Money label="You can invest a month (₹)" value={budget ?? 0} step={1_000}
              onChange={v => update({ ...s, monthlyBudget: v > 0 ? v : null })} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
        <span style={{ fontSize: 10, color: 'var(--cream-mute)', marginRight: 4 }}>Add a goal:</span>
        {KINDS.map(k => (
          <button key={k.id} className="seg-btn" disabled={s.goals.length >= MAX_GOALS} onClick={() => update(addGoal(s, k.id))}>+ {k.label}</button>
        ))}
      </div>

      {s.goals.length === 0 ? (
        <div className="card" style={{ fontSize: 11, color: 'var(--cream-mute)', padding: 30, textAlign: 'center', lineHeight: 1.7 }}>
          No goals yet. Most people start with an <strong style={{ color: 'var(--cream)' }}>emergency fund</strong> of three to
          six months of expenses, kept somewhere safe, before investing for anything else.
        </div>
      ) : (
        <div className="g2" style={{ alignItems: 'start' }}>
          <div>
            {s.goals.map(g => (
              <GoalCard key={g.id} goal={g} risk={risk} onNav={onNav}
                onChange={patch => update(updateGoal(s, g.id, patch))} onRemove={() => update(removeGoal(s, g.id))} />
            ))}
          </div>
          <div>
            <div className="card" style={{ marginBottom: 12 }}>
              <div className="ct">All goals together</div>
              <div className="bn" style={{ color: short ? 'var(--red)' : 'var(--gold)' }}>{rupees(total)}<span style={{ fontSize: 11, color: 'var(--cream-mute)' }}> a month</span></div>
              {budget != null && (
                <div style={{ fontSize: 10.5, color: short ? 'var(--red)' : 'var(--green)', marginTop: 4 }}>
                  {short ? `${rupees(total - budget)} more than the ${rupees(budget)} you can invest` : `Within the ${rupees(budget)} you can invest`}
                </div>
              )}
              {short && (
                <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7, marginTop: 8 }}>
                  Fund the emergency goal first, then the nearest goals, since they have the least time to catch up. For later
                  goals, push the date back, lower the target, or raise the SIP by 10% each year as your income grows.
                </div>
              )}
              <div style={{ marginTop: 10, display: 'grid', gap: 4 }}>
                {s.goals.map((g, i) => (
                  <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                    <span style={{ color: 'var(--cream-dim)' }}>{g.name} · {g.years}y</span>
                    <span style={mono}>{rupees(plans[i].sip)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card" style={{ marginBottom: 12 }}>
              <div className="ct">How the numbers are worked out</div>
              <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7 }}>
                Costs rise {pct(INFLATION)} a year. Planning returns are {pct(RATES.equity)} a year for shares,{' '}
                {pct(RATES.debt)} for bonds and {pct(RATES.gold)} for gold. These are rough long-run figures, not forecasts: any
                ten years can be much better or worse, which is why each goal also shows the SIP for a bad{' '}
                stretch, one that at most 1 in 10 past ones of its length fell below (a careful guess past nine years). The move from shares to bonds as the date nears is counted. SIPs are taken as paid at the start of each month. Taxes and fund costs are not included.
              </div>
            </div>

            <div className="card">
              <div className="ct">Before you start a SIP</div>
              <div style={{ fontSize: 10.5, color: 'var(--cream-dim)', lineHeight: 1.7 }}>
                Choose <strong>direct</strong> plans: same fund, lower yearly cost than regular plans, which adds up over
                many years. Keep the number of funds small: two or three per goal is plenty. This page explains kinds of
                fund; it is not advice to buy any of them.
              </div>
            </div>
          </div>
        </div>
      )}
      <SipHistory />
    </div>
  );
}
