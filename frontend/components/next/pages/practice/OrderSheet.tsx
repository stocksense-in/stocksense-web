'use client';
// One practice order, start to finish: choose a company, set it up, review, done. Nothing is placed without the review.
import { useEffect, useId, useRef, useState } from 'react';
import { fmtRupees, type StockOut } from '@/lib/api';
import { etfTag, gapInOrder } from '@/lib/etfHeld';
import { etfHref, MAX_PRACTICE_QTY, sharesFor } from '@/lib/links';
import { goOn } from '@/lib/courseOutline';
import { useCourse } from '@/lib/courseStore';
import { holiday, inSession } from '@/lib/market';

import { LAG_DAYS, longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { pricedBy, soldBy } from '@/lib/practiceActions';
import {
  affordable, buy, CHARGES, dayOf, DEFAULT_STOP, type EtfTag, FIRST_ORDER, newPortfolio, pricedTotal, sell, STARTERS, stopPrice, type Portfolio, type Side, type Trade,
} from '@/lib/paper';
import { todayInIndia } from '@/lib/rules';
import { inr, pct } from '@/lib/rulesWords';
import { EMPTY_NOTE, makeNote, readNote, withWhy, type NoteDraft, type Reading, type SaleWhy } from '@/lib/notes';
import { Badge, Chip } from '../../ui/Badge';
import { Button, ButtonLink, IconButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input } from '../../ui/Field';
import { Link } from '../../ui/Link';
import { Price } from '../../ui/Price';
import { Facts } from '../../ui/Stat';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { findListed, type Listed, listedName, listedNote } from '../checkup/listed';
import { WatchWarning } from '../stock/ExtraWatch';
import { InsolvencyWarning } from '../stock/Insolvency';
import { KeepLine, SellTax } from '../tax/SellTax';
import { LookBack, lookAtSale, sinceBuying, stoodBy, type Nifty } from '../notes/LookBack';
import { NoteEditor, NoteRecap, NoteReview, SellNote } from '../notes/Notes';
import { Gain, many, pricedAt, signed, Virtual } from './money';
import type { Quotes } from './usePractice';

type Stop = 'none' | 'usual' | 'other';
export interface Draft {
  side: Side;
  symbol: string | null;
  step: 'pick' | 'form' | 'review' | 'done';
  /** What was typed; null until then, so the starting quantity can wait for the price. */
  qty: string | null;
  stop: Stop | null;
  otherStop: string;
  trade?: Trade;
  /** Buying: why, and what would make them sell. Selling: what did. */
  note: NoteDraft;
  why: SaleWhy | null;
}

export const newDraft = (side: Side, symbol: string | null, qty: number | null = null): Draft =>
  ({ side, symbol, step: symbol ? 'form' : 'pick', qty: qty === null ? null : String(qty), stop: null, otherStop: '', note: EMPTY_NOTE, why: null });

export const PAUSED = 'Prices aren’t loading, so orders and safety sales are paused. Your portfolio is saved.';
const AMOUNTS = [5_000, 10_000, 20_000];

export function SafetyTip() {
  return <InfoTip term="Safety sale">Also called a stop loss. If the price drops this far, your shares are sold for you. After a sudden fall the sale can happen lower.</InfoTip>;
}

/** Works out an order from what is on the form, with the same buy() and sell() that will place it. */
function plan(d: Draft, quotes: Quotes, portfolio: Portfolio | null, reading: Reading | null | undefined, nifty: Nifty) {
  const stock = d.symbol ? quotes[d.symbol] : undefined;
  const base = portfolio ?? newPortfolio(new Date());
  const held = base.positions.find(p => p.symbol === d.symbol);
  const price = stock?.price ?? null, etf = held?.etf ?? (stock?.etf && etfTag(stock.etf));
  const start = d.side === 'SELL' ? held?.qty ?? 0 : price === null ? 0 : Math.max(1, Math.min(sharesFor(FIRST_ORDER, price), affordable(base.cash, price, todayInIndia(), etf)));
  const text = d.qty ?? (start ? String(start) : '');
  const qty = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  // Adding to a company already held starts from the limit it has. An ETF starts without one: it isn't one company that can fail.
  const stop: Stop = d.stop ?? (!held ? (etf ? 'none' : 'usual') : held.stopPct === null ? 'none' : held.stopPct === DEFAULT_STOP ? 'usual' : 'other');
  const otherStop = d.otherStop || (d.stop === null && held?.stopPct ? String(held.stopPct) : '');
  const stopPct = stop === 'none' ? null : stop === 'usual' ? DEFAULT_STOP : otherStop.trim() === '' ? NaN : Number(otherStop);
  const name = stock?.name ?? held?.name ?? STARTERS.find(s => s.symbol === d.symbol)?.name ?? d.symbol ?? '';
  const place = (on: Portfolio, now: Date) => d.side === 'BUY'
    ? buy(on, { symbol: d.symbol ?? '', name: stock?.name, sector: stock?.sector_label ?? stock?.sector, qty, price: price ?? 0, stopPct, ...pricedBy(stock), ...(etf && { etf }), note: etf || readNote(held?.note) ? undefined : makeNote(d.note, reading?.facts ?? null, now) }, now)
    : withWhy(sell(on, d.symbol ?? '', qty, price ?? 0, now, 'order', soldBy(stock)), d.why, held ? stoodBy(held, reading) : null);
  const result = place(base, new Date());
  const note = readNote(held?.note);
  const worth = pricedTotal(base, Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q?.price]))).total;
  const can = price === null ? 0 : affordable(base.cash, price, todayInIndia(), etf);
  const short = d.side === 'BUY' && price !== null && qty > can;
  const since = held && d.side === 'SELL' ? sinceBuying(base, held, price, dayOf(stock?.price_at ?? stock?.updated_at), nifty) : [];
  return { base, held, price, etf, gap: stock?.etf?.gap ?? null, since, text, qty, stop, otherStop, stopPct, name, place, result, worth, can, short, note, reading, gainPct: held && price !== null ? (price / held.avgCost - 1) * 100 : null };
}
type Plan = ReturnType<typeof plan>;

export function OrderSheet({ draft, onDraft, onClose, quotes, offline, onRetry, portfolio, onPlace, reading, onReadAgain, nifty }: {
  draft: Draft | null; onDraft: (d: Draft) => void; onClose: () => void; quotes: Quotes; offline: boolean; onRetry: () => void;
  portfolio: Portfolio | null; onPlace: (place: Plan['place']) => { trade: Trade } | { error: string };
  /** Today's figures behind the reasons to buy; undefined while they load. */ reading: Reading | null | undefined; onReadAgain: () => void; nifty: Nifty;
}) {
  const formId = useId();
  const body = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const step = draft?.step;
  // Each step starts at its top, for the eye and for screen readers.
  useEffect(() => { if (step) body.current?.focus(); }, [step]);

  const stock = draft?.symbol ? quotes[draft.symbol] : undefined;
  const p = draft ? plan(draft, quotes, portfolio, reading, nifty) : null;
  const set = (change: Partial<Draft>) => { setFailed(null); if (draft) onDraft({ ...draft, ...change }); };
  const verb = draft?.side === 'SELL' ? 'Sell' : 'Buy';
  const title = !draft || !p ? '' : draft.step === 'pick' ? 'Choose a company or ETF' : draft.step === 'form' ? `${verb} ${p.name}` : draft.step === 'review' ? 'Review your order' : 'Done';

  const lesson = goOn(useCourse().progress);
  const ready = !!p && p.result.ok && !offline;
  const place = () => {
    if (!p) return;
    const r = onPlace(p.place);
    if ('error' in r) setFailed(r.error); else set({ step: 'done', trade: r.trade });
  };

  const foot = !draft || !p || draft.step === 'pick' || (draft.step === 'form' && !p.price) ? undefined
    : draft.step === 'form' ? <Button type="submit" form={formId} variant="primary" block disabled={!ready}>Review order</Button>
    : draft.step === 'review' ? <><Button onClick={() => set({ step: 'form' })}>Change</Button><Button variant="primary" onClick={place} disabled={!ready}>Place practice order</Button></>
    : <>{lesson ? <ButtonLink href={lesson.href}>{lesson.label}</ButtonLink> : null}<Button variant="primary" onClick={onClose}>See my portfolio</Button></>;

  return (
    <Dialog open={!!draft} onClose={onClose} title={title} kind="sheet" foot={foot}>
      {draft && p ? (
        <div ref={body} tabIndex={-1} className="pt-sheet nx-stack">
          {draft.step === 'pick' ? <Pick onPick={s => set({ symbol: s, step: 'form' })} quotes={quotes} />
            : draft.step === 'done' && draft.trade ? <Done trade={draft.trade} name={p.name} portfolio={portfolio} nifty={nifty} />
            : stock === undefined && !offline ? <Loading what={`${p.name}’s price`}><Skeleton w="50%" h={24} /><Skeleton h={46} /><Skeleton h={90} /></Loading>
            : stock === undefined ? <ErrorState title="The price didn’t load" onRetry={onRetry}>{PAUSED}</ErrorState>
            : p.price === null || !stock ? (
              <EmptyState icon="search" title={`No price yet for ${p.name}`} actions={draft.side === 'BUY' ? <Button size="sm" onClick={() => set({ symbol: null, step: 'pick', qty: null })}>Choose another company</Button> : undefined}>
                An order needs a price. New listings and companies that trade rarely may not have one here.
              </EmptyState>
            ) : draft.step === 'form' ? <Form id={formId} draft={draft} p={p} stock={stock} set={set} offline={offline} onRetry={onRetry} ready={ready} onReadAgain={onReadAgain} />
            : <>{draft.side === 'BUY' ? <InsolvencyWarning stock={stock} /> : null}{draft.side === 'BUY' || stock.watch?.level === 'stop' ? <WatchWarning stock={stock} /> : null}<Review draft={draft} p={p} offline={offline} failed={failed} /></>}
        </div>
      ) : null}
    </Dialog>
  );
}

function Pick({ onPick, quotes }: { onPick: (symbol: string) => void; quotes: Quotes }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ q: string; list: Listed[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const list = await findListed(q, ctl.signal, 8);
      if (!ctl.signal.aborted) setHits({ q, list: list && list.filter(p => p.x.price !== null) });
    }, 200);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [q, attempt]);
  const waiting = q.length >= 2 && hits?.q !== q;
  return (
    <>
      <Input label="Company, ETF or symbol" icon="search" type="search" placeholder="Infosys" value={query} onChange={e => setQuery(e.target.value)} />
      {q.length < 2 ? (
        <div>
          <p className="nx-note">Or start with one of these. Well-known names to learn on, not picks.</p>
          <Starters quotes={quotes} onPick={onPick} />
        </div>
      ) : waiting && !hits ? <SkeletonRows rows={4} what="companies" />
        : hits?.list === null ? <ErrorState title="The search didn’t work" onRetry={() => { setHits(null); setAttempt(a => a + 1); }}>Check your connection and try again.</ErrorState>
        : !hits?.list?.length ? <EmptyState icon="search" title={`No company or ETF with a price matches “${q}”`}>Try the full name, or the NSE symbol.</EmptyState>
        : (
          <ul className="nx-list" aria-busy={waiting} style={{ opacity: waiting ? .6 : 1 }}>
            {hits.list.map(p => <CompanyButton key={p.x.symbol} symbol={p.x.symbol} name={listedName(p)} sector={listedNote(p)} price={p.x.price} onPick={onPick} />)}
          </ul>
        )}
    </>
  );
}

function CompanyButton({ symbol, name, sector, price, onPick }: { symbol: string; name: string; sector: string | null; price: number | null | undefined; onPick: (symbol: string) => void }) {
  return (
    <li>
      <button type="button" className="nx-item pt-company" onClick={() => onPick(symbol)}>
        <span style={{ minWidth: 0 }}><span className="nx-item-name pt-two">{name}</span><span className="nx-item-sub nx-clip">{[symbol, sector].filter(Boolean).join(', ')}</span></span>
        <span className="nx-item-end">{price === undefined ? <Skeleton w={64} /> : price === null ? <span className="nx-item-sub">No price yet</span> : <Price value={price} />}</span>
      </button>
    </li>
  );
}

export function Starters({ quotes, onPick, offline }: { quotes: Quotes; onPick: (symbol: string) => void; offline?: boolean }) {
  return (
    <ul className="nx-list">
      {STARTERS.map(s => {
        const q = quotes[s.symbol];
        return <CompanyButton key={s.symbol} {...s} price={q === undefined && !offline ? undefined : q?.price ?? null} onPick={onPick} />;
      })}
    </ul>
  );
}

/** Says a changing figure once it has settled, rather than on every press. */
function Announce({ text }: { text: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSaid(text), 700);
    return () => clearTimeout(t);
  }, [text]);
  return <p className="nx-sr" aria-live="polite">{said}</p>;
}

function Form({ id, draft, p, stock, set, offline, onRetry, ready, onReadAgain }: {
  id: string; draft: Draft; p: Plan; stock: StockOut; set: (d: Partial<Draft>) => void; offline: boolean; onRetry: () => void; ready: boolean; onReadAgain: () => void;
}) {
  const buying = draft.side === 'BUY';
  const price = p.price as number;
  const value = Number.isNaN(p.qty) ? null : p.qty * price;
  const trade = p.result.ok ? p.result.trade : null;
  const after = p.result.ok ? p.result.portfolio : null;
  const share = value === null ? null : (value / p.worth) * 100;
  const stopBad = buying && p.stop === 'other' && !(p.stopPct! > 0 && p.stopPct! < 100);
  const limit = after && buying ? stopPrice(after.positions.find(x => x.symbol === stock.symbol)!) : null;
  const shares = (n: number) => many(n, p.etf), one = p.etf ? 'unit' : 'share', gap = stock.etf ? gapInOrder(stock.etf.gap, value, buying) : null;
  const qtyError = p.short ? (p.can ? `You have ${fmtRupees(p.base.cash, 0)}. That buys ${shares(p.can)}.` : `You have ${fmtRupees(p.base.cash, 0)}, which doesn’t cover one ${one}.`)
    : !buying && p.held && p.qty > p.held.qty ? `You have ${shares(p.held.qty)}.`
    : !buying && !p.held ? `You no longer own this ${p.etf ? 'ETF' : 'company'}.`
    : Number.isNaN(p.qty) || p.qty < 1 ? `Type a whole number of ${one}s, 1 or more.` : null;
  const step = (by: number) => set({ qty: String(Math.min(MAX_PRACTICE_QTY, Math.max(1, (Number.isNaN(p.qty) ? 0 : p.qty) + by))) });
  const shutFor = holiday(new Date()), late = useLate();
  return (
    <form id={id} className="nx-stack" onSubmit={e => { e.preventDefault(); if (ready) set({ step: 'review', qty: String(p.qty) }); }}>
      <div>
        <p className="pt-price"><Price value={price} /><Virtual /></p>
        <p className="nx-note">{pricedAt(stock.price_at ?? stock.updated_at)}{p.held ? `. You own ${shares(p.held.qty)}` : ''}.</p>
        {late ? <p className="nx-note">This order fills at that price, not at today’s. Real orders fill at the price of the moment, which may be quite different.</p> : inSession(new Date()) ? null : <p className="nx-note">{shutFor ? `The market is shut today (${shutFor}).` : 'The market is closed.'} This order uses the last price.</p>}
      </div>
      {buying ? <InsolvencyWarning stock={stock} /> : null}
      {buying || stock.watch?.level === 'stop' ? <WatchWarning stock={stock} /> : null}
      {gap ? <p className="nx-note">{gap} <Link className="nx-text-link" href={etfHref(stock.etf!.symbol)}>More on this gap</Link></p> : null}
      {offline ? <ErrorState title="Orders are paused" onRetry={onRetry}>{PAUSED}</ErrorState> : null}

      <div className="nx-stack pt-tight">
        <div className="pt-qty">
          <Input label={`How many ${one}s?`} inputMode="numeric" value={p.text} maxLength={6} onChange={e => set({ qty: e.target.value })}
            error={qtyError} hint={value === null ? undefined : `${fmtRupees(value, 0)}${buying && share !== null ? `, ${share < 1 ? 'under 1' : Math.round(share)}% of your money` : ''}`} />
          <IconButton icon="minus" label={`One ${one} fewer`} onClick={() => step(-1)} disabled={!(p.qty > 1)} />
          <IconButton icon="plus" label={`One ${one} more`} onClick={() => step(1)} />
        </div>
        {p.short && p.can ? <div><Button size="sm" onClick={() => set({ qty: String(p.can) })}>{buying ? 'Buy' : 'Sell'} {p.can.toLocaleString('en-IN')} instead</Button></div> : null}
        <div className="nx-row nx-wrap pt-chips" role="group" aria-label={buying ? `${p.etf ? 'Units' : 'Shares'} for about this much` : 'How much of what you own'}>
          {buying ? AMOUNTS.map(a => <Chip key={a} onClick={() => set({ qty: String(Math.max(1, sharesFor(a, price))) })}><span className="nx-sr">About </span>{fmtRupees(a)}</Chip>)
            : p.held && p.held.qty > 1 ? <><Chip onClick={() => set({ qty: String(Math.max(1, Math.floor(p.held!.qty / 2))) })}>Half</Chip><Chip onClick={() => set({ qty: String(p.held!.qty) })}>All {p.held.qty.toLocaleString('en-IN')}</Chip></> : null}
        </div>
        <Announce text={value === null ? '' : `${shares(p.qty)}, ${fmtRupees(value, 0)}`} />
      </div>

      {!buying || p.etf ? null : p.note ? <section className="nt-sell nx-stack" aria-label="Why you bought it before"><h3>Why you bought it before</h3><NoteReview symbol={stock.symbol} note={p.note} reading={p.reading} gainPct={p.gainPct} onRetry={onReadAgain} links={false} /></section>
        : <NoteEditor draft={draft.note} onChange={note => set({ note })} reading={p.reading} onRetry={onReadAgain} />}

      {buying ? (
        <div className="nx-stack pt-tight">
          <span className="nx-label">Sell if it falls by<SafetyTip /></span>
          <div><Segmented<Stop> label="Sell if it falls by" value={p.stop} onChange={stop => set({ stop })} options={[{ id: 'none', label: 'None', name: 'No safety sale' }, { id: 'usual', label: `${DEFAULT_STOP}%` }, { id: 'other', label: 'Other' }]} /></div>
          {p.stop === 'other' ? <Input label="Fall, in %" inputMode="decimal" value={p.otherStop} onChange={e => set({ stop: 'other', otherStop: e.target.value })} error={stopBad ? 'Type a number above 0 and below 100.' : null} /> : null}
          {limit !== null ? <p className="nx-note">Sells at about {fmtRupees(limit, 0)}{p.held ? ', measured from the average you paid' : ''}.</p> : p.stop === 'none' ? <p className="nx-note">You’d decide when to sell, however far it falls.</p> : null}
        </div>
      ) : null}

      {trade && !buying ? (
        <SellTax unit={p.etf ? 'units' : 'shares'} sale={saleOf(p.base, trade)} extra={[{ label: <>Charges<ChargesTip etf={p.etf} /></>, value: fmtRupees(trade.charges, 0) }]} after={fmtRupees(after!.cash, 0)} />
      ) : trade ? (
        <Facts items={[
          { label: <>Charges<ChargesTip etf={p.etf} /></>, value: fmtRupees(trade.charges, 0) },
          { label: 'You pay', value: fmtRupees(trade.qty * trade.price + trade.charges, 0) },
          { label: 'Cash left', value: fmtRupees(after!.cash, 0) },
        ]} />
      ) : null}

      {!buying && p.held && !p.etf ? <SellNote symbol={stock.symbol} note={p.note} reading={p.reading} outcome={p.since} why={draft.why} onWhy={why => set({ why })} onRetry={onReadAgain} /> : null}
    </form>
  );
}

const saleOf = (on: Portfolio, t: Trade) => ({ p: on, id: t.symbol, qty: t.qty, price: t.price, charges: t.charges, got: t.qty * t.price - t.charges, pnl: t.pnl ?? 0 });

function ChargesTip({ etf }: { etf?: EtfTag }) {
  if (etf) return <InfoTip term="Charges">Stamp duty, exchange and SEBI fees, and GST, as on shares. {etf === 'equity' || etf === 'unsure' ? `STT is only on the sale, ${pct(CHARGES.sttEtf)} of the value.` : 'There is no STT on an ETF of this kind.'} Selling adds a depository fee of about {inr(CHARGES.dp)}. Your broker may charge brokerage too.</InfoTip>;
  return <InfoTip term="Charges">Taxes and exchange fees you’d pay on a real buy: STT, stamp duty, exchange and SEBI fees, and GST. Selling adds a depository fee of about {inr(CHARGES.dp)}.</InfoTip>;
}

function Review({ draft, p, offline, failed }: { draft: Draft; p: Plan; offline: boolean; failed: string | null }) {
  if (!p.result.ok) return <p className="nx-error" role="alert">{p.result.error}</p>;
  const { trade, portfolio } = p.result;
  const limit = draft.side === 'BUY' ? stopPrice(portfolio.positions.find(x => x.symbol === trade.symbol)!) : null;
  const total = trade.qty * trade.price, shares = (n: number) => many(n, trade.etf), gap = gapInOrder(p.gap, total, draft.side === 'BUY');
  return (
    <>
      <div><Virtual /></div>
      <p className="pt-say">
        {draft.side === 'BUY'
          ? <>Buy <strong>{shares(trade.qty)}</strong> of {p.name} for <strong>{fmtRupees(total + trade.charges, 0)}</strong> of virtual money{limit === null ? ', with no safety sale.' : <>, and sell if the price falls to about <strong>{fmtRupees(limit, 0)}</strong>.</>}</>
          : <>Sell <strong>{shares(trade.qty)}</strong> of {p.name} for <strong>{fmtRupees(total - trade.charges, 0)}</strong> of virtual money after charges.</>}
      </p>
      {trade.pnl !== null ? <p className="nx-prose">On these {trade.etf ? 'units' : 'shares'} that is <Gain value={trade.pnl} /> after every charge, buying and selling.</p> : null}
      {trade.side === 'SELL' ? <KeepLine sale={saleOf(p.base, trade)} /> : null}
      {gap ? <p className="nx-prose">{gap}</p> : null}
      {draft.side === 'BUY' && !p.note && !p.etf ? <NoteRecap draft={draft.note} reading={p.reading} /> : null}
      <p className="nx-note">{trade.sharesDay && trade.priceDay ? `It fills at the closing price of ${longDay(trade.priceDay)}: this site shows share prices at least ${LAG_DAYS} days late.` : 'The price can move until you place the order; the figures here follow it.'}</p>
      {offline ? <p className="nx-error" role="alert">{PAUSED}</p> : null}
      {failed ? <p className="nx-error" role="alert">{failed}</p> : null}
    </>
  );
}

/** Which day's price it was, when that isn't the newest one there is. */
function FilledAt({ trade: t }: { trade: Trade }) {
  return t.sharesDay && t.priceDay ? <p className="nx-prose">Filled at {fmtRupees(t.price)}, the closing price of {longDay(t.priceDay)}.</p> : null;
}

function Done({ trade, name, portfolio, nifty }: { trade: Trade; name: string; portfolio: Portfolio | null; nifty: Nifty }) {
  const now = portfolio?.positions.find(x => x.symbol === trade.symbol), shares = (n: number) => many(n, trade.etf);
  if (trade.side === 'SELL') {
    const look = portfolio ? lookAtSale(portfolio, trade, nifty) : null;
    return (
      <div className="nx-stack">
        <p role="status" className="pt-say">You sold <strong>{shares(trade.qty)}</strong> of {name} at {fmtRupees(trade.price)}: <strong className="nx-num">{signed(trade.pnl ?? 0)}</strong> after charges.</p>
        <FilledAt trade={trade} />
        <p className="nx-prose">{now ? `You still own ${shares(now.qty)}. ` : ''}The money is back in your practice cash.</p>
        {look ? <LookBack look={look} /> : null}
      </div>
    );
  }
  return (
    <div role="status" className="nx-stack">
      <p className="pt-say">You own <strong>{shares(now?.qty ?? trade.qty)}</strong> of {name}.</p>
      <FilledAt trade={trade} />
      <p className="nx-prose">The price will move every day; that’s normal. There’s nothing more you need to do today.</p>
      {trade.etf ? null : <p className="nx-prose">{readNote(now?.note) ? 'Your reasons are saved beside it. In about a month, or when new results come out, we’ll ask you to read them again and see how they’ve held up.' : 'If you like, write down why you bought it. The link is under its name in your portfolio.'}</p>}
      <div><Badge icon="check">Practice order placed</Badge></div>
    </div>
  );
}
