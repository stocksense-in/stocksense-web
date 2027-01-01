'use client';
// What the two Plan pages share: the split of an amount and how to make it real. Fields, words and small hooks are in basics.tsx, which many more
// pages use and which doesn't bring the rules of a split with it.
import type { ReactNode } from 'react';
import type { Mix } from '@/lib/goals';
import { aimGap, apportion, effectiveMix, MIN_SLICE, sharesFrom, SMALL_PART, type Asset, type Mode, type Slice } from '@/lib/invest';
import { Icon } from '../../ui/Icon';
import { ASSET, kindName, percent, rupees, yearsText } from './basics';
import '../plan.css';

export * from './basics';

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
