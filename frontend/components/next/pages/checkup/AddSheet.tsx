'use client';
// Adding a holding: shares or an ETF, a mutual fund or cash, or a whole list from a file. Everything typed here stays in this browser.
import { useEffect, useRef, useState } from 'react';
import { api, fmtRupees } from '@/lib/api';
import { addEtf, addFund, addStock, type HoldingsState, MAX_HOLDINGS, replacedByPaper, setCash } from '@/lib/checkup';
import type { Etf } from '@/lib/etf';
import { etfSplit } from '@/lib/etfHeld';
import type { FundSummary } from '@/lib/mf';

import type { Portfolio } from '@/lib/paper';
import { planChoices, planWords, type PlanChoice } from '@/lib/regular';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Input, RupeeInput } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Tabs';
import { WhichPlan } from '../regular/Regular';
import { laterPanel } from '../../ui/later';
import type { OnBring } from './BringIn';
import { findListed, type Listed, listedName, ListedRow } from './listed';
import { Picker } from './Picker';

/** Reading a broker's file takes as much code as the rest of the page's sheets together. */
export const loadFile = () => import('./BringIn');
const BringIn = laterPanel('the way to bring a list in', () => loadFile().then(m => m.BringIn), true);

export type AddTab = 'shares' | 'fund' | 'cash' | 'file';
type Errors = Partial<Record<'pick' | 'qty' | 'price' | 'put' | 'amount', string>>;


/** Each fund found, as the plans someone could hold. "Regular" or "direct" among the words picks one. */
const findFunds = async (text: string, signal: AbortSignal): Promise<PlanChoice<FundSummary>[] | null> => {
  const { words, plan } = planWords(text);
  if (!words) return [];
  const r = await api.mfFunds({ q: words, sort: 'name', limit: 6, regular: true }, signal);
  return r ? planChoices(r.funds, plan) : null;
};

export function AddSheet({ s, update, tab: first, practice, onImport, onBring }: {
  s: HoldingsState; update: (s: HoldingsState) => void; tab: AddTab; practice: Portfolio | null; onImport: () => void; onBring: OnBring;
}) {
  const [tab, setTab] = useState(first);
  const [added, setAdded] = useState<string | null>(null);
  const [round, setRound] = useState(0); // a fresh form after each one saved
  const full = s.holdings.length >= MAX_HOLDINGS;
  const save = (next: HoldingsState, name: string) => { update(next); setAdded(name); setRound(r => r + 1); };
  const replaced = practice ? replacedByPaper(s, practice) : [];
  return (
    <div className="nx-stack cu-add">
      <Segmented label="What to add" value={tab} onChange={t => { setTab(t); setAdded(null); }} options={[{ id: 'shares', label: 'Share or ETF' }, { id: 'fund', label: 'Mutual fund' }, { id: 'cash', label: 'Cash' }, { id: 'file', label: 'Whole list' }]} />
      <p role="status" className={added ? 'cu-added' : 'nx-sr'}>{added ? <><Icon name="check" size={18} />{added}</> : null}</p>
      {full && tab !== 'cash' && tab !== 'file' ? <p className="nx-note">The list holds up to {MAX_HOLDINGS} holdings. You can still add to ones already in it.</p> : null}
      {tab === 'shares' ? <SharesForm key={round} s={s} save={save} /> : tab === 'fund' ? <FundForm key={round} s={s} save={save} /> : tab === 'file' ? <BringIn s={s} onBring={onBring} /> : <CashForm s={s} save={save} />}
      {tab !== 'file' && practice && practice.positions.length ? (
        <div className="cu-practice">
          <h3>Bring in my practice portfolio</h3>
          <p>This is virtual money: use it only to try the check-up. It adds {practice.positions.length} {practice.positions.length === 1 ? 'company' : 'companies'} and sets cash to {fmtRupees(Math.round(practice.cash), 0)}, marked Virtual.{practice.funds?.length ? ' Your practice funds stay in Practice.' : ''}</p>
          {replaced.length ? <p><strong>It takes the place of the real {replaced.join(', ')} already in your list.</strong></p> : null}
          <Button size="sm" onClick={onImport}>Bring it in</Button>
        </div>
      ) : null}
    </div>
  );
}

/** Shows each error under its field, and moves to the first one. */
function useErrors() {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  useEffect(() => { if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [errors]);
  return { form, errors, setErrors };
}

const count = (text: string) => { const t = text.replace(/[,\s]/g, ''); return t ? Number(t) : NaN; };

const WHAT: Record<Etf['kind'], string> = { shares: 'shares of many companies', gold: 'gold', silver: 'silver', bonds: 'bonds', cash: 'loans for a day at a time', foreign: 'shares of foreign companies', mixed: 'shares and bonds' };

function SharesForm({ s, save }: { s: HoldingsState; save: (s: HoldingsState, name: string) => void }) {
  const { form, errors, setErrors } = useErrors();
  const [picked, setPicked] = useState<Listed | null>(null), stock = picked?.x ?? null, unit = picked?.etf ? 'unit' : 'share';
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const submit = () => {
    const n = count(qty), e: Errors = {};
    if (!stock) e.pick = 'Search for the company or ETF and choose it from the list.';
    if (!Number.isInteger(n) || n < 1) e.qty = `Enter a whole number of ${unit}s, at least 1.`;
    if (price === null || !(price > 0)) e.price = `Enter the average price you paid for one ${unit}.`;
    if (!stock || Object.keys(e).length) return setErrors(e);
    // One in the list by an earlier symbol gets these units added, not a second line.
    const before = picked!.etf ? s.holdings.find(h => h.kind === 'etf' && picked!.etf && picked!.x.was?.includes(h.symbol)) : undefined;
    const next = (picked!.etf ? addEtf : addStock)(s, { symbol: before?.kind === 'etf' ? before.symbol : stock.symbol, qty: n, avg: price! });
    if (next === s) return setErrors({ pick: s.holdings.length >= MAX_HOLDINGS ? `The list holds up to ${MAX_HOLDINGS} holdings.` : `We can’t add that with these figures. Check the ${unit}s and the price.` });
    save(next, `Added ${stock.name ?? stock.symbol}. Add another?`);
  };
  return (
    <form ref={form} className="nx-stack" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
      <Picker<Listed> label="Company or ETF" placeholder="Name or NSE symbol" min={2} load={findListed} name={listedName} picked={picked} onPick={setPicked} error={errors.pick}
        hint={picked?.etf ? `An ETF: it holds ${WHAT[picked.x.kind]}. ${etfSplit(picked.x).note ?? ''}`.trim() : undefined}
        row={p => <ListedRow p={p} />} />
      <Input label={`How many ${unit}s`} inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} error={errors.qty} />
      <RupeeInput label="Average price you paid for one" value={price} onChange={setPrice} error={errors.price} hint="On your broker’s holdings page, often called average or buy price." />
      <Button type="submit" variant="primary" block>Add {unit}s</Button>
    </form>
  );
}

const planName = (x: PlanChoice) => `${x.fund.name} (${x.plan === 'regular' ? 'Regular' : 'Direct'})`;

function FundForm({ s, save }: { s: HoldingsState; save: (s: HoldingsState, name: string) => void }) {
  const { form, errors, setErrors } = useErrors();
  const [fund, setFund] = useState<PlanChoice<FundSummary> | null>(null);
  const [put, setPut] = useState<number | null>(null);
  const [by, setBy] = useState<'value' | 'units'>('value');
  const [value, setValue] = useState<number | null>(null);
  const [units, setUnits] = useState('');
  const submit = () => {
    const amount = by === 'units' ? count(units) : value ?? NaN, e: Errors = {};
    if (!fund) e.pick = 'Search for the fund and choose it from the list.';
    if (put === null) e.put = 'Enter how much you have put in altogether.';
    if (!(amount > 0)) e.amount = by === 'units' ? 'Enter the units you hold, from your statement.' : 'Enter what it is worth today.';
    if (!fund || Object.keys(e).length) return setErrors(e);
    const next = addFund(s, { code: fund.fund.code, name: fund.fund.name, invested: put!, units: by === 'units' ? amount : null, value: by === 'value' ? amount : null, ...(fund.plan === 'regular' && { plan: fund.plan }) });
    if (next === s) return setErrors({ pick: s.holdings.length >= MAX_HOLDINGS ? `The list holds up to ${MAX_HOLDINGS} holdings.` : 'We can’t add that with these figures. Check the amounts.' });
    save(next, `Added ${planName(fund)}. Add another?`);
  };
  return (
    <form ref={form} className="nx-stack" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
      <Picker<PlanChoice<FundSummary>> label="Mutual fund" placeholder="Fund or company, such as parag" min={3} load={findFunds} name={planName} picked={fund} onPick={setFund} error={errors.pick}
        hint="Each fund has a direct plan and a regular plan. Choose the one you hold."
        row={x => <><span className="cu-option-name">{x.fund.name}</span><small><Badge tone={x.plan === 'regular' ? 'brass' : undefined}>{x.plan === 'regular' ? 'Regular plan' : 'Direct plan'}</Badge> {x.fund.category}</small></>} />
      <WhichPlan />
      <RupeeInput label="Put in altogether" value={put} onChange={setPut} error={errors.put} />
      <div className="nx-field">
        <span className="nx-label">What do you know?</span>
        <Segmented label="What do you know?" value={by} onChange={setBy} options={[{ id: 'value', label: 'Its value today' }, { id: 'units', label: 'My units' }]} />
      </div>
      {by === 'value' ? <RupeeInput label="Worth today" value={value} onChange={setValue} error={errors.amount} />
        : <Input label="Units you hold" inputMode="decimal" value={units} onChange={e => setUnits(e.target.value)} error={errors.amount}
            hint={fund ? `Valued at the ${fund.plan} plan’s own unit value, ${fmtRupees(fund.plan === 'regular' ? fund.fund.regular!.nav : fund.fund.nav)}.` : 'On your statement, next to the fund’s name. Each plan has its own unit value.'} />}
      <Button type="submit" variant="primary" block>Add fund</Button>
    </form>
  );
}

function CashForm({ s, save }: { s: HoldingsState; save: (s: HoldingsState, name: string) => void }) {
  const [cash, setCashNow] = useState<number | null>(s.cash || null);
  return (
    <form className="nx-stack" noValidate onSubmit={e => { e.preventDefault(); save(setCash(s, cash ?? 0), cash ? `Cash is now ${fmtRupees(cash, 0)}.` : 'Cash removed.'); }}>
      <RupeeInput label="Cash set aside for investing" value={cash} onChange={setCashNow} hint="Savings or deposits meant for investing count with the steady part. Leave out your emergency fund." />
      <Button type="submit" variant="primary" block>Save cash</Button>
    </form>
  );
}
