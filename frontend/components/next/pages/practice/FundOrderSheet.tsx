'use client';
// One practice order for a mutual fund: choose it, say how much, review, done. Bought by amount at the latest
// NAV, which the sheet always dates. The rules are buyFund() and sellFund() in lib/paper.ts.
import { useEffect, useId, useRef, useState } from 'react';
import { api, fmtRupees } from '@/lib/api';
import type { FundSummary } from '@/lib/mf';
import { fmtDate } from '@/lib/dates';
import { fundKey } from '@/lib/tax';
import {
  buyFund, FIRST_ORDER, fundWorth, MIN_FUND_ORDER, newPortfolio, pricedTotal, sellFund, unitsFor, type FundResult, type FundTrade, type Portfolio, type Side,
} from '@/lib/paper';
import { Badge, Chip } from '../../ui/Badge';
import { Button, ButtonLink } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { Input, RupeeInput } from '../../ui/Field';
import { Price } from '../../ui/Price';
import { Facts } from '../../ui/Stat';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../../ui/State';
import { KeepLine, SellTax } from '../tax/SellTax';
import { FundsLeftOut, units } from './fundWords';
import { Gain, navText, paise, signed, Virtual } from './money';
import type { FundQuotes } from './usePractice';

export interface FundDraft {
  side: Side;
  code: number | null;
  step: 'pick' | 'form' | 'review' | 'done';
  /** What was typed; undefined until then, so the starting amount can follow the cash. */
  amount?: number | null;
  trade?: FundTrade;
}
export const newFundDraft = (side: Side, code: number | null): FundDraft => ({ side, code, step: code === null ? 'pick' : 'form' });

const AMOUNTS = [1_000, 5_000, 10_000, 25_000];

/** Kinds to look through, not picks: each opens its funds by name. */
const KINDS: { label: string; q: { category: string; tracks?: string } }[] = [
  { label: 'NIFTY 50 index', q: { category: 'Index Fund (Equity)', tracks: 'NIFTY 50' } },
  { label: 'Flexi cap', q: { category: 'Flexi Cap' } },
  { label: 'Liquid', q: { category: 'Liquid' } },
  { label: 'Corporate bond', q: { category: 'Corporate Bond' } },
  { label: 'Gold', q: { category: 'FoF Domestic', tracks: 'Gold' } },
];

/** Works out the order with the same functions that will place it. */
function plan(d: FundDraft, quotes: FundQuotes, portfolio: Portfolio | null) {
  const base = portfolio ?? newPortfolio(new Date());
  const held = base.funds?.find(f => f.code === d.code) ?? null;
  const quote = d.code === null ? undefined : quotes[d.code];
  // The holding's own value is used when it is newer than the one just loaded, or when none loaded.
  const nav = quote && !(held && held.navDate > quote.nav_date) ? { nav: quote.nav, date: quote.nav_date } : held ? { nav: held.nav, date: held.navDate } : null;
  const name = quote?.name ?? held?.name ?? 'this fund';
  const worth = held ? fundWorth(held) : 0;
  const start = d.side === 'SELL' ? worth : Math.max(MIN_FUND_ORDER, Math.min(FIRST_ORDER, Math.floor(base.cash)));
  const amount = d.amount === undefined ? start : d.amount;
  const place = (on: Portfolio, now: Date): FundResult => {
    if (d.code === null || !nav) return { ok: false, error: 'No value for this fund yet.' };
    if (d.side === 'BUY') return buyFund(on, { code: d.code, name, category: quote?.category ?? held?.category, amount: amount ?? 0, nav: nav.nav, navDate: nav.date }, now);
    const has = on.funds?.find(f => f.code === d.code);
    return sellFund(on, d.code, has ? unitsFor(has, amount ?? 0) : 0, now);
  };
  return { base, held, quote, nav, name, worth, amount, place, result: place(base, new Date()) };
}
type Plan = ReturnType<typeof plan>;

export function FundOrderSheet({ draft, onDraft, onClose, quotes, onRetry, portfolio, onPlace }: {
  draft: FundDraft | null; onDraft: (d: FundDraft) => void; onClose: () => void; quotes: FundQuotes; onRetry: () => void;
  portfolio: Portfolio | null; onPlace: (place: Plan['place']) => { trade: FundTrade } | { error: string };
}) {
  const formId = useId();
  const body = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const step = draft?.step;
  useEffect(() => { if (step) body.current?.focus(); }, [step]);

  const p = draft ? plan(draft, quotes, portfolio) : null;
  const set = (change: Partial<FundDraft>) => { setFailed(null); if (draft) onDraft({ ...draft, ...change }); };
  const verb = draft?.side === 'SELL' ? 'Sell' : 'Buy';
  const title = !draft || !p ? '' : draft.step === 'pick' ? 'Choose a fund' : draft.step === 'form' ? `${verb} ${p.name}` : draft.step === 'review' ? 'Review your order' : 'Done';
  const ready = !!p && p.result.ok;
  const place = () => {
    if (!p) return;
    const r = onPlace(p.place);
    if ('error' in r) setFailed(r.error); else set({ step: 'done', trade: r.trade });
  };
  const foot = !draft || !p || draft.step === 'pick' || (draft.step === 'form' && !p.nav) ? undefined
    : draft.step === 'form' ? <Button type="submit" form={formId} variant="primary" block disabled={!ready}>Review order</Button>
    : draft.step === 'review' ? <><Button onClick={() => set({ step: 'form' })}>Change</Button><Button variant="primary" onClick={place} disabled={!ready}>Place practice order</Button></>
    : <><ButtonLink href="/invest">Plan an amount</ButtonLink><Button variant="primary" onClick={onClose}>See my portfolio</Button></>;

  return (
    <Dialog open={!!draft} onClose={onClose} title={title} kind="sheet" foot={foot}>
      {draft && p ? (
        <div ref={body} tabIndex={-1} className="pt-sheet nx-stack">
          {draft.step === 'pick' ? <Pick onPick={code => set({ code, step: 'form' })} />
            : draft.step === 'done' && draft.trade ? <Done trade={draft.trade} portfolio={portfolio} />
            : !p.nav && p.quote === undefined ? <Loading what="the fund"><Skeleton w="50%" h={24} /><Skeleton h={46} /><Skeleton h={90} /></Loading>
            : !p.nav ? <ErrorState title="The fund didn’t load" onRetry={onRetry}>A practice order needs its latest value. Your portfolio is saved. <button type="button" className="nx-text-link" onClick={() => set({ code: null, step: 'pick' })}>Choose another fund</button></ErrorState>
            : draft.step === 'form' ? <Form id={formId} draft={draft} p={p} nav={p.nav} set={set} ready={ready} />
            : <Review draft={draft} p={p} failed={failed} />}
        </div>
      ) : null}
    </Dialog>
  );
}

function Pick({ onPick }: { onPick: (code: number) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<number | null>(0);
  const [hits, setHits] = useState<{ key: string; list: FundSummary[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();
  const searching = q.length >= 2;
  const key = searching ? `q:${q}` : kind === null ? '' : `k:${kind}`;
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await api.mfFunds(key.startsWith('q:') ? { q: key.slice(2), sort: 'name', limit: 12 } : { ...KINDS[Number(key.slice(2))].q, sort: 'name', limit: 100 }, ctl.signal);
      if (!ctl.signal.aborted) setHits({ key, list: r && r.funds });
    }, key.startsWith('q:') ? 200 : 0);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [key, attempt]);
  const now = hits?.key === key ? hits : null;
  return (
    <>
      <Input label="Fund name" icon="search" type="search" placeholder="UTI Nifty 50" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="nx-stack pt-tight">
        <p className="nx-note">Or look through a kind, in order of name. None of these is a pick.</p>
        <div className="nx-row nx-wrap pt-chips" role="group" aria-label="Kinds of fund">
          {KINDS.map((k, i) => <Chip key={k.label} pressed={!searching && kind === i} onClick={() => { setQuery(''); setKind(i); }}>{k.label}</Chip>)}
        </div>
      </div>
      {!now ? <SkeletonRows rows={4} what="funds" />
        : now.list === null ? <ErrorState title="The funds didn’t load" onRetry={() => { setHits(null); setAttempt(a => a + 1); }}>Check your connection and try again.</ErrorState>
        : !now.list.length ? <EmptyState icon="search" title={searching ? `No fund matches “${q}”` : 'No funds of this kind right now'}>Try part of its name, or the fund company’s.</EmptyState>
        : (
          <ul className="nx-list">
            {now.list.map(f => (
              <li key={f.code}>
                <button type="button" className="nx-item pt-company" onClick={() => onPick(f.code)}>
                  <span style={{ minWidth: 0 }}><span className="nx-item-name pt-two">{f.name}</span><span className="nx-item-sub nx-clip">{f.category}</span></span>
                  <span className="nx-item-end"><Price value={f.nav} /><span className="nx-item-sub" style={{ display: 'block' }}>{fmtDate(f.nav_date)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}

function Form({ id, draft, p, nav, set, ready }: { id: string; draft: FundDraft; p: Plan; nav: { nav: number; date: string }; set: (d: Partial<FundDraft>) => void; ready: boolean }) {
  const buying = draft.side === 'BUY';
  const trade = p.result.ok ? p.result.trade : null;
  const min = p.quote?.min_investment ?? null;
  const share = buying && p.amount ? (p.amount / (pricedTotal(p.base, Object.fromEntries(p.base.positions.map(x => [x.symbol, x.avgCost]))).total || 1)) * 100 : null;
  const error = p.amount === null ? 'Type an amount such as 5,000.'
    : buying && p.amount > p.base.cash ? `You have ${paise(p.base.cash)} in cash.`
    : buying && p.amount < MIN_FUND_ORDER ? `Put in ${fmtRupees(MIN_FUND_ORDER)} or more.`
    : !buying && !p.held ? 'You no longer own this fund.'
    : !buying && p.amount > p.worth + 0.005 ? `Yours is worth ${paise(p.worth)}.`
    : !buying && !(p.amount > 0) ? 'Type an amount above 0.' : null;
  const valid = ready && !error;
  return (
    <form id={id} className="nx-stack" onSubmit={e => { e.preventDefault(); if (valid) set({ step: 'review', amount: p.amount }); }}>
      <div>
        <p className="pt-price"><span className="nx-num">{navText(nav.nav)}</span><Virtual /></p>
        <p className="nx-note">Value of one unit on {fmtDate(nav.date)}, the latest we have.{p.held ? ` You own ${units(p.held.units)}, worth ${paise(p.worth)}.` : ''}</p>
        {p.quote === null ? <p className="nx-note">We couldn’t check for a newer value just now.</p> : null}
      </div>
      <div className="nx-stack pt-tight">
        <RupeeInput label={buying ? 'How much to put in?' : 'How much to take out?'} value={p.amount} onChange={amount => set({ amount })} error={error}
          hint={buying && share !== null ? `${share < 1 ? 'Under 1' : Math.round(share)}% of your practice money` : undefined} />
        <div className="nx-row nx-wrap pt-chips" role="group" aria-label={buying ? 'Amounts' : 'How much of what you own'}>
          {buying ? AMOUNTS.filter(a => a <= p.base.cash).map(a => <Chip key={a} onClick={() => set({ amount: a })}>{fmtRupees(a)}</Chip>)
            : <><Chip onClick={() => set({ amount: Math.round(p.worth / 2) })}>Half</Chip><Chip onClick={() => set({ amount: p.worth })}>All of it</Chip></>}
        </div>
        {buying && !p.held && min !== null && p.amount !== null && p.amount < min ? <p className="nx-note">A real first purchase of this fund needs {fmtRupees(min)} or more. You can still practise with less.</p> : null}
      </div>
      {trade && !error && !buying ? (
        <SellTax unit="units" sale={saleOf(p.base, trade)} extra={[{ label: 'You sell', value: units(trade.units) }]} after={paise(p.result.ok ? p.result.portfolio.cash : 0)} />
      ) : trade && !error ? (
        <Facts items={[
          { label: 'Stamp duty, inside the amount', value: paise(trade.charges) },
          { label: 'You get', value: units(trade.units) },
          { label: 'Cash left', value: paise(p.result.ok ? p.result.portfolio.cash : 0) },
        ]} />
      ) : null}
      <Disclosure summary="What this leaves out"><FundsLeftOut /></Disclosure>
    </form>
  );
}

function Review({ draft, p, failed }: { draft: FundDraft; p: Plan; failed: string | null }) {
  if (!p.result.ok) return <p className="nx-error" role="alert">{p.result.error}</p>;
  const t = p.result.trade;
  return (
    <>
      <div><Virtual /></div>
      <p className="pt-say">
        {draft.side === 'BUY' ? <>Put <strong>{paise(t.amount)}</strong> of virtual money into {p.name}: <strong>{units(t.units)}</strong> at {navText(t.nav)}, its value on {fmtDate(t.navDate)}.</>
          : <>Sell <strong>{units(t.units)}</strong> of {p.name} for <strong>{paise(t.amount)}</strong> of virtual money, at {navText(t.nav)}, its value on {fmtDate(t.navDate)}.</>}
      </p>
      {t.pnl !== null ? <p className="nx-prose">On these units that is <Gain value={t.pnl} />, before any exit load.</p> : <p className="nx-prose">{paise(t.charges)} of it is stamp duty.</p>}
      {t.side === 'SELL' ? <KeepLine sale={saleOf(p.base, t)} /> : null}
      {failed ? <p className="nx-error" role="alert">{failed}</p> : null}
    </>
  );
}

const saleOf = (on: Portfolio, t: FundTrade) => ({ p: on, id: fundKey(t.code), qty: t.units, price: t.nav, charges: t.charges, got: t.amount, pnl: t.pnl ?? 0 });

function Done({ trade: t, portfolio }: { trade: FundTrade; portfolio: Portfolio | null }) {
  const now = portfolio?.funds?.find(f => f.code === t.code);
  if (t.side === 'SELL') {
    return (
      <div role="status" className="nx-stack">
        <p className="pt-say">You sold <strong>{units(t.units)}</strong> of {t.name}: <strong className="nx-num">{signed(t.pnl ?? 0)}</strong>, before any exit load and tax. Tax this year, on the Practice page, counts it.</p>
        <p className="nx-prose">{now ? `You still own ${units(now.units)}. ` : ''}The money is back in your practice cash. A real sale takes one to three working days to reach your bank.</p>
      </div>
    );
  }
  return (
    <div role="status" className="nx-stack">
      <p className="pt-say">You own <strong>{units(now?.units ?? t.units)}</strong> of {t.name}.</p>
      <p className="nx-prose">Its value changes once each trading day, at night, and shows here when StockSense has it.</p>
      <div><Badge icon="check">Practice order placed</Badge></div>
    </div>
  );
}
