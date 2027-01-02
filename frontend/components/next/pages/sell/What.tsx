'use client';
// What is being sold: from What I own, from a search, or typed by hand. Then when it was bought, since tax is counted by purchase.
import { useEffect, useId, useRef, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { currentKeys, holdingKey, isReal } from '@/lib/goalBook';
import { useGoals } from '@/lib/goalsStore';
import type { Etf } from '@/lib/etf';
import { etfTaxKind } from '@/lib/etfHeld';
import type { Holding } from '@/lib/holdings';
import type { FundDetail, FundSummary } from '@/lib/mf';

import { planChoices, planWords, type PlanChoice } from '@/lib/regular';
import { buysProblem, buysProblemAt, MAX_BUYS, owned, paidFor, priceOf, sipBuys, type Buy, type fromHash, type Saved, type What } from '@/lib/sell';
import { dayInIndia, fundKind, type TaxKind } from '@/lib/tax';
import { Button, IconButton } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Input, RupeeInput, Select } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Loading, Skeleton } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';
import { findListed, type Listed, ListedRow, listedName } from '../checkup/listed';
import { Picker } from '../checkup/Picker';
import { useOwned } from '../goals/useOwned';
import { focusOn, rupees } from '../plan/basics';
import { pricedAt } from '../practice/money';
import { many } from './parts';

/** What is known before the purchases are filled in. A missing price or kind is asked for. */
interface Start { what: Omit<What, 'price'> & { price: number | null }; buys: Buy[]; /** The price didn't load. */ failed?: boolean }
type Chosen = { held: number } | { symbol: string } | { stock: StockOut } | { etf: Etf } | { fund: PlanChoice<FundSummary> } | { typed: What['kind'] } | { saved: true };

const findShares = (words: string, signal: AbortSignal) => findListed(words, signal).then(r => r?.filter(p => p.etf || priceOf(p.x) !== null) ?? null);
const startOfEtf = (e: Etf): Start => ({ what: { kind: 'etf', name: e.name, symbol: e.symbol, price: e.price, tax: etfTaxKind(e), at: e.price_date }, buys: [] });
const findFunds = async (text: string, signal: AbortSignal): Promise<PlanChoice<FundSummary>[] | null> => {
  const { words, plan } = planWords(text);
  if (!words) return [];
  const r = await api.mfFunds({ q: words, sort: 'name', limit: 6, regular: true }, signal);
  return r ? planChoices(r.funds, plan) : null;
};
const planName = (c: PlanChoice<FundSummary>) => `${c.fund.name}${c.plan === 'regular' ? ' (Regular)' : ''}`;
const startOfStock = (x: StockOut): Start => ({ what: { kind: 'stock', name: x.name ?? x.symbol, symbol: x.symbol, price: priceOf(x), tax: 'equity', at: x.price_at ?? x.updated_at }, buys: [] });
const startOfFund = (f: FundSummary, plan: 'direct' | 'regular'): Start => ({ what: {
  kind: 'fund', name: plan === 'regular' ? `${f.name} (Regular)` : f.name, code: f.code, category: f.category, price: (plan === 'regular' ? f.regular?.nav : f.nav) ?? null,
  tax: fundKind(f.category, f.name), at: f.nav_date, ...(plan === 'regular' && { plan }),
}, buys: [] });

export function WhatStep({ saved, from, onDone }: { saved: Saved; from: ReturnType<typeof fromHash>; onDone: (what: What, buys: Buy[]) => void }) {
  // The page is in the browser by now, so nothing saved means nothing owned, not “still loading”.
  const mine = useOwned(true);
  const { state: goals } = useGoals();
  const held = mine.state?.holdings ?? [];
  const linked: Chosen | null = from.held !== undefined && held.some(h => h.id === from.held) ? { held: from.held }
    : from.symbol ? (h => (h ? { held: h.id } : { symbol: from.symbol! }))(held.find(h => h.kind !== 'fund' && h.symbol === from.symbol)) : null;
  const goal = from.goal !== undefined ? goals?.goals.find(g => g.id === from.goal) ?? null : null;
  const [chosen, setChosen] = useState<Chosen | null | undefined>(undefined);
  const pick = chosen !== undefined ? chosen : linked ?? (saved.what && goal === null ? { saved: true as const } : null);
  const choose = (p: Chosen | null) => { setChosen(p); focusOn('sip-at'); };
  const keys = goal?.track ? new Set(currentKeys(goal.track.holds, mine.state, goals!.goals.filter(g => g.id !== goal.id))) : null;
  const shown = keys && held.some(h => keys.has(holdingKey(h))) ? held.filter(h => keys.has(holdingKey(h))) : held;

  if (pick) return <Known key={JSON.stringify(pick)} pick={pick} saved={saved} mine={mine} onBack={() => choose(null)} onDone={onDone} />;
  return (
    <Card className="nx-stack fs-step">
      <div className="fs-title"><h2 id="sip-at" tabIndex={-1}>What are you thinking of selling?</h2>
        {keys && shown !== held ? <p>These belong to your goal, {goal!.name}.</p> : null}</div>
      {shown.length ? (
        <section>
          <h3>From What I own</h3>
          <ul className="nx-list cu-about">{shown.map(h => {
            const r = mine.rows?.find(x => x.id === h.id);
            return <li key={h.id}><button type="button" onClick={() => choose({ held: h.id })}><span>{r?.label ?? (h.kind === 'fund' ? h.name : h.symbol)}</span><span className="nx-num">{r?.value != null ? rupees(r.value) : ''}</span><Icon name="chevron-right" size={18} /></button></li>;
          })}</ul>
        </section>
      ) : null}
      <Other first={!shown.length} onPick={choose} />
    </Card>
  );
}

function Other({ first, onPick }: { first: boolean; onPick: (p: Chosen) => void }) {
  const [kind, setKind] = useState<What['kind']>('stock');
  return (
    <section className="nx-stack se-other">
      <h3>{first ? 'Find it' : 'Something else'}</h3>
      <div><Segmented<What['kind']> label="What it is" value={kind} onChange={setKind} options={[{ id: 'stock', label: 'Share or ETF' }, { id: 'fund', label: 'Mutual fund' }]} /></div>
      {kind === 'stock'
        ? <Picker<Listed> key="s" label="Company or ETF" placeholder="Name or NSE symbol" min={2} load={findShares} name={listedName} picked={null} onPick={p => p && onPick(p.etf ? { etf: p.x } : { stock: p.x })} row={p => <ListedRow p={p} />} />
        : <Picker<PlanChoice<FundSummary>> key="f" label="Mutual fund" placeholder="Fund or company, such as parag" min={3} load={findFunds} name={planName} picked={null} onPick={x => x && onPick({ fund: x })}
          row={x => <><span className="nx-clip">{planName(x)}</span><small>{x.fund.category}</small></>} />}
      <div><Button variant="quiet" size="sm" onClick={() => onPick({ typed: kind })}>Type its name and price yourself</Button></div>
    </section>
  );
}

/** Turns a choice into what is known about it, loading the price where that is needed. */
function Known({ pick, saved, mine, onBack, onDone }: { pick: Chosen; saved: Saved; mine: ReturnType<typeof useOwned>; onBack: () => void; onDone: (what: What, buys: Buy[]) => void }) {
  const h: Holding | null = 'held' in pick ? mine.state?.holdings.find(x => x.id === pick.held && isReal(x)) ?? null : null;
  const code = h?.kind === 'fund' ? h.code : null, symbol = 'symbol' in pick ? pick.symbol : null, units = h?.kind === 'etf' ? h.symbol : null;
  const [got, setGot] = useState<{ fund?: FundDetail | null; stock?: StockOut | null; etf?: Etf | null } | null>(null);
  useEffect(() => {
    if (code === null && symbol === null && units === null) return;
    const ctl = new AbortController();
    const ask = units !== null ? api.etfsOf(units, ctl.signal).then(r => ({ etf: r?.etfs[0] ?? null })) : code !== null ? api.mfFund(code, ctl.signal).then(fund => ({ fund })) : api.stock(symbol!, ctl.signal).then(d => ({ stock: d?.stock ?? null }));
    ask.then(r => { if (!ctl.signal.aborted) setGot(r); });
    return () => ctl.abort();
  }, [code, symbol, units]);

  const start = ((): Start | null | undefined => {
    if ('saved' in pick) return { what: saved.what!, buys: saved.buys };
    if ('stock' in pick) return startOfStock(pick.stock);
    if ('etf' in pick) return startOfEtf(pick.etf);
    if ('fund' in pick) return startOfFund(pick.fund.fund, pick.fund.plan);
    if ('typed' in pick) return { what: { kind: pick.typed, name: '', price: null, tax: pick.typed === 'stock' ? 'equity' : null }, buys: [] };
    if ('symbol' in pick) return got && (got.stock ? startOfStock(got.stock) : { what: { kind: 'stock', name: pick.symbol, symbol: pick.symbol, price: null, tax: 'equity' }, buys: [], failed: true });
    if (h?.kind === 'stock') {
      const r = mine.rows?.find(x => x.id === h.id);
      return mine.rows && { what: { kind: 'stock', name: r?.label ?? h.symbol, symbol: h.symbol, price: r?.value != null ? Math.round(r.value / h.qty * 100) / 100 : null, tax: 'equity', held: h.id }, buys: [{ day: h.bought ?? null, qty: h.qty, price: h.avg }], failed: r?.value == null };
    }
    if (h?.kind === 'etf') {
      if (!got) return undefined;
      const s: Start = got.etf ? startOfEtf(got.etf) : { what: { kind: 'etf', name: h.symbol, price: null, tax: null }, buys: [], failed: true };
      return { ...s, what: { ...s.what, symbol: h.symbol, held: h.id }, buys: [{ day: h.bought ?? null, qty: h.qty, price: h.avg }] };
    }
    if (h?.kind === 'fund') {
      if (!got) return undefined;
      const s = got.fund ? startOfFund(got.fund, h.plan ?? 'direct') : { what: { kind: 'fund' as const, name: h.name, code: h.code, price: h.units && h.value ? h.value / h.units : null, tax: fundKind(null, h.name), ...(h.plan && { plan: h.plan }) }, buys: [], failed: true };
      // Entered as an amount, so the units are what that amount buys at the latest value.
      const units = h.units ?? (h.value && s.what.price ? Math.round(h.value / s.what.price * 1000) / 1000 : null);
      return { ...s, what: { ...s.what, held: h.id }, buys: units ? [{ day: h.bought ?? null, qty: units, price: Math.round(h.invested / units * 1e4) / 1e4 }] : [] };
    }
    return undefined;
  })();

  if (!start) return <Card><Loading what="its price"><Skeleton w="60%" h={28} /><Skeleton h={180} /></Loading></Card>;
  return <Purchases start={start} onBack={onBack} onDone={onDone} />;
}

interface Line { key: number; day: string; qty: string; price: string }
const num = (t: string) => { const x = t.replace(/[,\s₹]/g, ''); return /^\d*\.?\d+$|^\d+\.$/.test(x) ? Number(x) : NaN; };
const KINDS: { id: TaxKind | ''; label: string }[] = [
  { id: '', label: 'Choose one' }, { id: 'equity', label: 'Mostly Indian shares (65% or more)' }, { id: 'debt', label: 'Mostly bonds or deposits (65% or more)' }, { id: 'other', label: 'Something else: gold, overseas or an even mix' },
];

/** The same for one on the exchange, where the third kind is taxed as listed things are. */
const ETF_KINDS: typeof KINDS = [...KINDS.slice(0, 2), { id: 'listedDebt', label: 'Mostly bonds or deposits (65% or more)' }, { id: 'listed', label: 'Something else: gold, silver, foreign shares or an even mix' }];

function Purchases({ start, onBack, onDone }: { start: Start; onBack: () => void; onDone: (what: What, buys: Buy[]) => void }) {
  const w = start.what, stock = w.kind === 'stock', etf = w.kind === 'etf', one = stock ? 'share' : 'unit', typed = !w.symbol && !w.code;
  const today = dayInIndia(new Date());
  const [name, setName] = useState(w.name);
  const [price, setPrice] = useState(w.price === null ? '' : String(w.price));
  const [kind, setKind] = useState<TaxKind | null>(w.tax);
  const [lines, setLines] = useState<Line[]>(() => (start.buys.length ? start.buys : [null]).map((b, i) => ({ key: i, day: b?.day ?? '', qty: b ? String(b.qty) : '', price: b ? String(b.price) : '' })));
  const [tried, setTried] = useState(false);
  const errorId = useId(), form = useRef<HTMLFormElement>(null);
  const buys: Buy[] = lines.map(l => ({ day: l.day || null, qty: num(l.qty), price: num(l.price) }));
  const wrong = { name: name.trim() ? null : 'Type a name for it.', price: num(price) > 0 ? null : `Type the price of one ${one}.`, kind: kind ? null : 'Choose what it mostly holds.', buys: buysProblem(buys, w.kind, today) };
  const bad = wrong.name ?? wrong.price ?? wrong.kind ?? wrong.buys;
  const setLine = (key: number, r: Partial<Line>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...r } : l)));
  const add = () => { const key = Math.max(...lines.map(l => l.key)) + 1; setLines([...lines, { key, day: '', qty: '', price: '' }]); setTimeout(() => document.getElementById(`${errorId}-${key}`)?.querySelector('input')?.focus(), 0); };
  const submit = () => {
    setTried(true);
    if (!bad) onDone({ ...w, name: name.trim(), price: num(price), tax: kind }, buys);
    else setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  // What is wrong with the purchases is said once, at the foot, and belongs to the fields it is about.
  const at = tried && wrong.buys ? buysProblemAt(buys, w.kind, today) : null;
  const off = (i: number, field: 'day' | 'qty' | 'price') => (at?.i === i && at.field === field ? { 'aria-invalid': true, 'aria-describedby': `${errorId}-wrong` } : {});
  const edited = w.price !== null && num(price) !== w.price;

  return (
    <Card>
      <form ref={form} className="nx-stack fs-step" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
        <div className="fs-title"><h2 id="sip-at" tabIndex={-1}>{typed ? (stock ? 'Your shares' : 'Your fund') : w.name}</h2><p>Tax is counted for each purchase, the oldest first. Your {stock || etf ? 'broker’s app or contract notes show' : 'account statement shows'} the days and prices.</p></div>
        {start.failed ? <p className="nx-note">Its latest price didn’t load, so type it here. The sums work without a connection.</p> : null}
        {typed ? <Input label={stock ? 'Company' : 'Fund'} value={name} maxLength={120} onChange={e => setName(e.target.value)} error={tried ? wrong.name : null} /> : null}
        <div className="se-price"><Input label={`Price of one ${one} now`} inputMode="decimal" maxLength={14} value={price} onChange={e => setPrice(e.target.value)} error={tried ? wrong.price : null}
          hint={w.at && !edited ? `${stock ? pricedAt(w.at) : `${etf ? 'Price at the close' : 'Value of one unit'} on ${new Date(`${w.at.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`}. Your app may show a newer one.` : undefined} /></div>
        {typed && stock ? <p className="nx-note">For an ETF, go back and search for it: it is taxed by what it holds, not as a share.</p> : null}
        {!stock && w.tax === null ? <Select label="What does it mostly hold?" value={kind ?? ''} error={tried ? wrong.kind : null} onChange={v => setKind((v || null) as TaxKind | null)} options={(etf ? ETF_KINDS : KINDS).map(k => ({ id: k.id, label: k.label }))}
          hint={etf ? 'This decides how it is taxed, and we can’t tell for this one. Its factsheet says, on the fund house’s website.' : 'This decides how it is taxed. The fund’s page or factsheet says.'} /> : null}

        <section className="nx-stack se-buys" aria-labelledby={`${errorId}-h`}>
          <h3 id={`${errorId}-h`}>When you bought</h3>
          {lines.map((l, i) => (
            <div key={l.key} id={`${errorId}-${l.key}`} className="se-buy" role="group" aria-label={`Purchase ${i + 1}`}>
              <Input label={lines.length > 1 ? 'Day' : 'Day (leave empty if you don’t know)'} type="date" min="1990-01-01" max={today} value={l.day} {...off(i, 'day')} onChange={e => setLine(l.key, { day: e.target.value })} />
              <Input label={stock ? 'Shares' : 'Units'} inputMode={stock || etf ? 'numeric' : 'decimal'} maxLength={14} value={l.qty} {...off(i, 'qty')} onChange={e => setLine(l.key, { qty: e.target.value })} />
              <Input label={`Paid for one ${one}`} inputMode="decimal" maxLength={14} value={l.price} {...off(i, 'price')} onChange={e => setLine(l.key, { price: e.target.value })} />
              {lines.length > 1 ? <IconButton icon="close" label={`Remove purchase ${i + 1}`} onClick={() => setLines(lines.filter(x => x.key !== l.key))} /> : null}
            </div>
          ))}
          {lines.length > 1 && !wrong.buys ? <p className="nx-note">In all, {many(w as What, owned(buys))} for {rupees(paidFor(buys))}.</p> : null}
          <div className="nx-row nx-wrap"><Button size="sm" icon="plus" onClick={add} disabled={lines.length >= MAX_BUYS}>Another purchase</Button></div>
          {w.code && !w.plan ? <Disclosure summary="I put in the same amount every month"><Sip code={w.code} today={today} onUse={b => setLines(b.map((x, i) => ({ key: Date.now() + i, day: x.day!, qty: String(x.qty), price: String(x.price) })))} /></Disclosure> : null}
          <Disclosure summary="Bonus shares, splits, or shares given to you">
            <p>Shares from a bonus cost ₹0 and count from the day they arrived: add them as a purchase with 0 as the price. After a split, type today’s number of shares and divide what you paid for one. Shares you were given or inherited have rules of their own, which we don’t work out.</p>
          </Disclosure>
        </section>
        <div className="fs-bar">
          {tried && bad ? <p className="fs-missing" id={`${errorId}-wrong`} role="alert"><Icon name="alert" size={16} />{bad}</p> : null}
          <Button variant="quiet" onClick={onBack}>Choose something else</Button>
          <Button type="submit" variant="primary">Next: why</Button>
        </div>
      </form>
    </Card>
  );
}

/** A monthly SIP as its own purchases, from the fund's past values. */
function Sip({ code, today, onUse }: { code: number; today: string; onUse: (b: Buy[]) => void }) {
  const [amount, setAmount] = useState<number | null>(null);
  const [from, setFrom] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'none' | number>('idle');
  const run = async () => {
    setState('busy');
    const f = await api.mfFund(code);
    if (!f) return setState('failed');
    const navs = [...f.weekly, ...(f.weekly.at(-1)?.date === f.nav_date ? [] : [{ date: f.nav_date, nav: f.nav }])];
    if (!navs.length || navs[0].date > from) return setState('none');
    const b = sipBuys(navs, { from, to: today, amount: amount! });
    if (!b.length) return setState('none');
    onUse(b); setState(b.length);
  };
  return (
    <div className="nx-stack">
      <p>We fill in one purchase a month from the fund’s past values. They are weekly, so each can be a few days off, and it counts on no missed months. Your statement has the exact units.</p>
      <div className="fs-two">
        <RupeeInput label="Each month" value={amount} onChange={setAmount} />
        <Input label="First one on" type="date" min="2006-01-01" max={today} value={from} onChange={e => setFrom(e.target.value)} />
      </div>
      <div><Button size="sm" busy={state === 'busy'} disabled={!(amount && amount >= 10) || !from || from > today} onClick={run}>Fill in the purchases</Button></div>
      <p className="nx-note" role="status">{state === 'failed' ? 'The fund’s values didn’t load. Try again in a moment.' : state === 'none' ? 'We don’t have the fund’s values back to that day. Type the purchases from your statement.' : typeof state === 'number' ? `${state} purchases filled in above, in place of what was there.` : ''}</p>
    </div>
  );
}
