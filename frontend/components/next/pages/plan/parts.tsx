'use client';
// What the two Plan pages share: choosing by behaviour, a year field, the split of an amount, and small hooks.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fmtRupees } from '@/lib/api';
import type { Mix } from '@/lib/goals';
import { aimGap, apportion, effectiveMix, MIN_SLICE, sharesFrom, SMALL_PART, type Asset, type Mode, type Slice } from '@/lib/invest';
import type { Risk } from '@/lib/profile';
import { Icon } from '../../ui/Icon';
import '../plan.css';

export const rupees = (v: number) => fmtRupees(Math.round(v), 0);
export const percent = (v: number) => `${Math.round(v * 100)}%`;
export const yearsText = (n: number) => `${n} year${n === 1 ? '' : 's'}`;

/** From a plan to a real purchase, for both Plan pages. `children` is how to practise it first. */
export function DoItSteps({ mode, shares, children }: { mode: Mode; /** Part of it is in shares, for more than three years. */ shares?: boolean; children: ReactNode }) {
  return (
    <ol className="pl-steps">
      <li>Finish KYC once, with your PAN and bank account. It covers every fund house.</li>
      <li>Choose the <strong>direct</strong> plan of each fund: same fund, lower cost.</li>
      <li>{mode === 'monthly' ? 'Set the SIP for just after payday.' : 'If a fall would worry you, spread it over 6–12 months.'}</li>
      <li>{children}</li>
      <li>Look again once a year. If one part has grown far ahead, put new money into the others before selling any.</li>
      {shares ? <li>As the date nears, move the shares part to bonds: all of it by the time three years are left. A fall can’t then take money you’re about to need.</li> : null}
    </ol>
  );
}

/** Moves focus once the change that shows the element is on the page. */
export const focusOn = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0);

/** Risk asked as what someone would do, which they know, instead of a label they would have to guess. */
export const RISK_CHOICES: { id: Risk; label: string }[] = [
  { id: 'conservative', label: 'Sell to stop the loss' }, { id: 'moderate', label: 'Wait it out' }, { id: 'aggressive', label: 'Add more' },
];
export const RISK_QUESTION = 'If shares fell by a third, what would you do?';

/** One answer out of a few. Arrow keys move the choice; pressing one also calls `onPick`, to move on. */
export function Choice<T extends string>({ labelledBy, options, value, onChange, onPick }: {
  labelledBy: string; options: { id: T; label: ReactNode }[]; value: T | undefined; onChange: (v: T) => void; onPick?: (v: T) => void;
}) {
  const at = options.findIndex(o => o.id === value);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(0, at);
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const n = (to + options.length) % options.length;
    onChange(options[n].id);
    e.currentTarget.querySelectorAll<HTMLElement>('button')[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="pl-choice" data-short={options.length === 2 || undefined} onKeyDown={onKey}>
      {options.map((o, i) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} tabIndex={i === Math.max(0, at) ? 0 : -1} onClick={() => { onChange(o.id); onPick?.(o.id); }}>
          <i aria-hidden="true" />{o.label}
        </button>
      ))}
    </div>
  );
}

/** Years, by slider or typed: two ways to set one value under one label. */
export function YearsField({ label, hideLabel, value, onChange, max, hint }: {
  label: string; hideLabel?: boolean; value: number; onChange: (v: number) => void; max: number; hint?: ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const top = Math.max(max, value);
  return (
    <div className="nx-field">
      <label htmlFor={id} className={hideLabel ? 'nx-sr' : 'nx-label'}>{label}</label>
      <div className="pl-years">
        <input className="nx-slider" type="range" min={1} max={top} value={value} aria-label={label} aria-valuetext={yearsText(value)} aria-describedby={hint ? `${id}-note` : undefined}
          onChange={e => { setDraft(null); onChange(Number(e.target.value)); }} style={{ '--nx-at': `${((value - 1) / (top - 1)) * 100}%` } as React.CSSProperties} />
        <div className="nx-input">
          <input id={id} type="text" inputMode="numeric" autoComplete="off" value={draft ?? String(value)} aria-describedby={hint ? `${id}-note` : undefined}
            onChange={e => {
              const text = e.target.value.replace(/\D/g, '').slice(0, 2);
              setDraft(text);
              const n = Number(text);
              if (n >= 1 && n <= top) onChange(n);
            }}
            onBlur={() => { if (Number(draft) > top) onChange(top); setDraft(null); }} />
          <span aria-hidden="true">{value === 1 ? 'year' : 'years'}</span>
        </div>
      </div>
      {hint ? <p className="nx-hint" id={`${id}-note`}>{hint}</p> : null}
    </div>
  );
}

export const ASSET: Record<Asset, { name: string; color: string }> = {
  emergency: { name: 'Emergency fund', color: 'var(--nx-ink-3)' },
  equity: { name: 'Shares', color: 'var(--nx-s1)' },
  both: { name: 'Shares and bonds in one fund', color: 'var(--nx-s1)' },
  debt: { name: 'Bonds', color: 'var(--nx-s3)' },
  gold: { name: 'Gold', color: 'var(--nx-s2)' },
  stocks: { name: 'Shares you pick yourself', color: 'var(--nx-s4)' },
};

/** "Index Fund (NIFTY 50)" → "Index fund (NIFTY 50)". */
export const kindName = (kind: string) => kind.replace(/ Fund\b/g, ' fund');

export interface Part { asset: Asset; sub: string; pct: number; amount: number }

/** A split as a bar, then each part with its share and rupees; a part opens what it goes into. */
export function SplitList({ parts, onOpen }: { parts: Part[]; onOpen: (asset: Asset) => void }) {
  return (
    <div>
      <div className="pl-bar" aria-hidden="true">{parts.map(p => <i key={p.asset} style={{ flexGrow: p.amount, background: ASSET[p.asset].color }} />)}</div>
      <ul className="nx-list">
        {parts.map(p => (
          <li key={p.asset}>
            <button type="button" className="pl-part" aria-haspopup="dialog" onClick={() => onOpen(p.asset)}>
              <i aria-hidden="true" style={{ background: ASSET[p.asset].color }} />
              <span className="pl-part-name">{ASSET[p.asset].name}<small>{p.sub}</small></span>
              <span className="nx-num pl-part-pct">{p.pct < 1 ? 'under 1' : p.pct}%</span>
              <strong className="nx-num">{rupees(p.amount)}</strong>
              <Icon name="chevron-right" size={18} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What splitMoney() gave, a line for each part. */
export function partsOf(slices: Slice[]): Part[] {
  const assets = (['emergency', 'equity', 'both', 'debt', 'gold', 'stocks'] as const).filter(a => slices.some(s => s.asset === a));
  const of = (a: Asset) => slices.filter(s => s.asset === a), amounts = assets.map(a => of(a).reduce((x, s) => x + s.amount, 0)), pcts = apportion(amounts, 100);
  return assets.map((asset, i) => ({ asset, amount: amounts[i], pct: pcts[i], sub: asset === 'stocks' ? 'Optional' : of(asset).length === 1 ? kindName(of(asset)[0].kind) : `${of(asset).length} kinds of fund` }));
}

/** Says why a small amount has less in shares than its years would allow, and from what amount it comes close. */
export function AimNote({ years, target, slices, mode }: { years: number; target: Mix; slices: Slice[]; mode: Mode }) {
  const gap = aimGap(target, slices, mode);
  if (!gap) return null;
  const per = mode === 'monthly' ? ' a month' : '', held = effectiveMix(slices.filter(s => s.asset !== 'emergency'));
  const why = {
    one: `because an amount this small fits one fund, and that one keeps about ${percent(held.equity)} there`,
    none: `because that part would be under ${rupees(SMALL_PART[mode])}${per}, and what is too small goes to bonds, never into shares`,
    bonds: `because bonds get at least ${rupees(MIN_SLICE[mode])}${per}, about what a fund asks for`,
    whole: `because each part is in whole hundreds, and we round shares down, never up`,
  }[gap];
  return <p className="nx-note">For {yearsText(Math.max(1, Math.round(years)))} we’d aim for {percent(target.equity)} in shares. This has {held.equity > 0 ? `about ${percent(held.equity)}` : 'none'}, {why}. From about {rupees(sharesFrom(target, mode))}{per} it comes close to {percent(target.equity)}.</p>;
}

/** Text for a live region: the latest wording once it has stopped changing, and nothing on arrival. */
export function useSettled(text: string, wait = 500): string {
  const first = useRef(text);
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (text === first.current && !said) return;
    const t = setTimeout(() => setSaid(text), wait);
    return () => clearTimeout(t);
  }, [text, wait, said]);
  return said;
}

export { useWide } from '../../ui/useWide';
