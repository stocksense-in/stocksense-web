'use client';
import { useId, useState } from 'react';
import { fmtDate } from '@/lib/dates';
import { holdingKey, ownerOf, setAside } from '@/lib/goalBook';
import { useGoals } from '@/lib/goalsStore';
import { BIG_SHARE, goalLine, newMoneyForPart, owned, partOfAll, qtyForCash, qtyForPart, unlocked } from '@/lib/sell';
import { rulesOn, TEXT_DAY } from '@/lib/rules';
import { count } from '@/lib/rulesWords';
import { dayInIndia } from '@/lib/tax';
import { Button } from '../../ui/Button';
import { Input, RupeeInput } from '../../ui/Field';
import { Facts } from '../../ui/Stat';
import { InfoTip } from '../../ui/Tooltip';
import { useOwned } from '../goals/useOwned';
import { goalName } from '../money/parts';
import { Choice, percent, rupees, useSettled } from '../plan/basics';
import { Step } from '../sip/parts';
import { billsFor, leastKept, many, qtyOf, stepOf, unit, useAsk, useHolding, type SellStep } from './parts';

const show = (n: number) => String(Math.round(n * 1000) / 1000);

export function MuchStep({ s, set, onNext, onBack }: SellStep) {
  const id = useId(), w = s.what, all = owned(s.buys), step = stepOf(w), ask = useAsk(s, true);
  const mine = useOwned(!!w.held), h = useHolding(w), { state: goals } = useGoals();
  const [part, setPart] = useState(s.qty !== null);
  const [text, setText] = useState(s.qty === null ? '' : show(s.qty));
  const n = /^\d*\.?\d+$/.test(text.replace(/,/g, '').trim()) ? Number(text.replace(/,/g, '')) : NaN;
  const wrong = !part ? null : !(n > 0) || (w.kind !== 'fund' && !Number.isInteger(n)) ? `Type ${w.kind !== 'fund' ? `a whole number of ${unit(w)}` : 'how many units'}, up to ${show(all)}.` : n > all ? `You have ${many(w, all)}.` : null;
  const take = (q: number) => { const v = Math.min(all, q); setPart(true); setText(show(v)); set({ qty: v < all ? v : null }); };
  const type = (t: string) => { setText(t); const v = Number(t.replace(/,/g, '')); if (v > 0 && v < all && (w.kind === 'fund' || Number.isInteger(v))) set({ qty: v }); else if (v === all) set({ qty: null }); };

  const value = all * w.price, qty = wrong ? 0 : qtyOf(s), sold = qty * w.price;
  const list = mine.rows?.length ? mine.rows.reduce((a, r) => a + (r.value ?? 0), 0) + (mine.state?.cash ?? 0) : null;
  const total = s.total ?? (list !== null && list >= value ? list : null);
  const share = total === null ? null : partOfAll(value, sold, total);
  const small = total === null ? null : qtyForPart(BIG_SHARE, value, total, w.price, step);

  // Said once the figures stand still: the buttons beside the field change it without a word.
  const said = useSettled(wrong || !sold ? '' : `${many(w, qty)}, worth ${rupees(sold)}.${share ? ` ${percent(share.now)} of everything now, ${percent(share.moved)} after.` : ''}`, 800);
  const need = s.why === 'need' ? s.need : null, forNeed = need ? qtyForCash(need, all, step, q => leastKept(billsFor(ask(q)))) : null;
  const tidy = (x: number) => (w.kind !== 'fund' ? Math.max(1, Math.round(x)) : Math.round(x * 1000) / 1000);
  const quick = [
    ...(need && forNeed !== null && forNeed < all ? [{ label: `The least that leaves ${rupees(need)}`, qty: forNeed }] : []),
    ...(s.why === 'big' && small && small < all ? [{ label: `Enough to bring it to ${percent(BIG_SHARE)}`, qty: small }] : []),
    ...(tidy(all / 4) < all ? [{ label: 'A quarter', qty: tidy(all / 4) }] : []), ...(tidy(all / 2) < all ? [{ label: 'Half', qty: tidy(all / 2) }] : []),
  ];
  const goal = h && goals ? ownerOf(goals.goals, holdingKey(h)) : null, t = goal?.track;
  const held = (goals?.goals ?? []).reduce((a, g) => a + setAside(g), 0);
  const locked = w.kind === 'fund' && /elss|tax sav/i.test(`${w.category ?? ''} ${w.name}`) ? unlocked(s.buys, dayInIndia(new Date())) : null;

  return (
    <Step title="How much of it?" sub={`You have ${many(w, all)}, worth ${rupees(value)}.`} missing={wrong} next="Next: what you’d get" onNext={onNext} onBack={onBack}>
      <section className="fs-ask">
        <p role="status" className="nx-sr">{said}</p>
        <h3 id={id} className="nx-sr">How much to sell</h3>
        <Choice labelledBy={id} value={part ? 'part' : 'all'} onChange={v => { setPart(v === 'part'); if (v === 'all') { set({ qty: null }); } else if (!(n > 0 && n < all)) take(tidy(all / 2)); }}
          options={[{ id: 'all', label: 'All of it' }, { id: 'part', label: 'A part' }]} />
        {part ? (
          <>
            <div className="se-price"><Input label={`How many ${unit(w)}`} inputMode={w.kind !== 'fund' ? 'numeric' : 'decimal'} maxLength={14} value={text} onChange={e => type(e.target.value)} error={text ? wrong : null} hint={sold ? `Worth ${rupees(sold)}.` : undefined} /></div>
            {all > step ? <div className="nx-row nx-wrap">{quick.map(q => <Button key={q.label} size="sm" onClick={() => take(q.qty)}>{q.label}</Button>)}</div> : null}
          </>
        ) : null}
        {need && forNeed === null ? <p className="nx-note">Even all of it leaves less than {rupees(need)} after charges and tax.</p> : null}
        {locked ? <p className="nx-note">Units of a tax-saving fund can’t be sold for {count(rulesOn(TEXT_DAY).elssYears)} years. {s.buys.some(b => !b.day) ? 'Add the day you bought them to see which ones can be.' : `Of yours, ${many(w, locked.qty)} can be today.${locked.next ? ` The next ones from ${fmtDate(locked.next)}.` : ''}`}</p> : null}
      </section>

      <section className="fs-ask">
        <h3>What that does to all your money</h3>
        <div className="se-price"><RupeeInput label="Everything you have saved and invested" value={total} onChange={v => set({ total: v && v > 0 ? v : null })}
          tip={<InfoTip term="Everything">Shares, funds, deposits, gold and savings, with this holding in it. A rough figure is enough.</InfoTip>}
          hint={s.total === null && total !== null ? `From What I own.${held > 0 && !goal ? ` Your goals hold ${rupees(held)}: add that here if it is other money.` : ' Change it if you have more elsewhere.'}` : undefined}
          error={total !== null && total < value - 0.5 ? `That is less than this holding alone, ${rupees(value)}.` : null} /></div>
        {share && !wrong ? (
          <div className="fs-follows">
            <Facts items={[
              { label: 'Part of everything now', value: percent(share.now) },
              { label: 'After, if the money stays invested elsewhere', value: percent(share.moved) },
              { label: 'After, if you spend it', value: percent(share.spent) },
            ]} />
            {w.kind === 'stock' ? (share.now > BIG_SHARE
              ? <p>If this company’s price halved, you’d lose about {percent(share.now / 2)} of everything. After the sale, about {percent(share.moved / 2)}.{s.why === 'big' && small ? ` To bring it to ${percent(BIG_SHARE)} without a sale, you’d put about ${rupees(newMoneyForPart(BIG_SHARE, value, total!))} of new money into other things.` : ''}</p>
              : <p>If this company’s price halved, you’d lose about {percent(share.now / 2)} of everything.</p>)
              : w.kind === 'etf' ? <p>An ETF isn’t one company. How far it can fall depends on what it holds: many companies, one industry, gold or bonds.</p>
              : <p>A fund is spread over many companies or bonds, so a large part in one fund is a different thing from a large part in one company.</p>}
          </div>
        ) : null}
        {goal && t && !wrong ? <p>{goalLine({ name: goalName(goal), has: setAside(goal), cost: t.cost }, sold, rupees)} You need it by {fmtDate(t.by)}. Moving it to something else for the same goal takes only the tax and charges out.</p> : null}
      </section>
    </Step>
  );
}
