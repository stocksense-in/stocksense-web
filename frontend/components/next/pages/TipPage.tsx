'use client';
// Check a tip: what the message says about itself, what the figures say about the share, and what stays unanswered.
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import { todayIST } from '@/lib/calendar';
import { shortName } from '@/lib/compare';
import { watchLine } from '@/lib/extraWatch';
import { findShares } from '@/lib/findShare';
import { caseWords, warns } from '@/lib/insolvency';
import { day, ending, facts, FIRST_COUNT, fromMessage, NO_TIP, promised, promiseTarget, signs, smeFacts, statedPrice, stops, target, tipHref, tipSymbol, type Tip } from '@/lib/tipCheck';
import { lateDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { useTipsBefore } from '@/lib/tipCountStore';
import { plain, readMessage, targetFor } from '@/lib/tipMessage';
import { PageHeader } from '../shell/Shell';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Fold } from '../ui/Fold';
import { ErrorState, SkeletonRows } from '../ui/State';
import { toast } from '../ui/Toast';
import { WatchBanner } from './stock/ExtraWatch';
import { InsolvencyBanner } from './stock/Insolvency';
import { Facts, Message, NotOnNse, Report, SmeCard, TargetCard, TheEnd } from './tip/Answers';
import { useSettled } from '../ui/useSettled';
import { EtfCard } from './tip/LaterEtf';
import { OnPhone } from './tip/OnPhone';
import { EXAMPLE, Paste, WhichShare } from './tip/Paste';
import { TipForm } from './tip/TipForm';
import { useShared } from './tip/useShared';
import { useShareNames } from './tip/useShareNames';
import { useTip } from './tip/useTip';
import './checkup.css'; // the search box's list
import './tip.css';

/** Loaded with the first message, which keeps the page light on a cheap phone. Without a connection by then, the rest of the page still works. */
const Reply = dynamic(() => import('./tip/Reply').then(m => m.Reply, () => function NoReply() { return <p className="nx-note">The answer for the group didn’t load. Check your connection, then open this page again.</p>; }), { ssr: false });

export function TipPage() {
  const late = useLate();
  const symbol = tipSymbol(useSearchParams());
  const { got, retry } = useTip(symbol);
  // The pasted text is held here and handed only to the rules in lib/. Nothing that talks to the network may take it: see lib/tipPrivacy.test.ts.
  const [message, setMessage] = useState('');
  const { names, load: loadNames } = useShareNames();
  const text = useDeferredValue(message); // a very long one takes a moment to read, and typing shouldn't wait for it
  const read = useMemo(() => {
    if (!text.trim()) return null;
    const p = plain(text), shares = typeof names === 'object' ? findShares(p, names) : null;
    return { shares, reading: readMessage(p, !!shares && shares.sure.length + shares.ask.length + shares.sme.length + shares.etfs.length > 0) };
  }, [text, names]);
  // The message fills in the answers, and the person's own changes go on top of them.
  const [edits, setEdits] = useState<Partial<Tip>>({});
  const { tip, says } = useMemo((): { tip: Tip; /** The price it gives for the chosen share. */ says: number | null } => {
    if (!read) return { tip: { ...NO_TIP, ...edits }, says: null };
    const named = [...[...(read.shares?.sure ?? []), ...(read.shares?.sme ?? []), ...(read.shares?.etfs ?? [])].map(s => ({ from: s.from, symbols: [s.share.symbol] })), ...(read.shares?.ask ?? []).map(a => ({ from: a.from, symbols: a.choices.map(c => c.symbol) }))];
    const me = named.find(n => symbol && n.symbols.includes(symbol)), others = named.filter(n => n !== me).map(n => n.from);
    const its = (list?: typeof read.reading.now) => (me || !named.length ? targetFor(read.reading, me?.from ?? -1, others, list) : null);
    return { tip: { ...fromMessage(read.reading, its()), ...edits }, says: me ? its(read.reading.now) : null };
  }, [read, edits, symbol]);
  const setTip = (change: (t: Tip) => Tip) => {
    const next = change(tip);
    setEdits(e => ({ ...e, ...Object.fromEntries((Object.keys(next) as (keyof Tip)[]).filter(k => next[k] !== tip[k]).map(k => [k, next[k]])) }));
  };
  const paste = (text: string) => { setMessage(text); setEdits(e => (e.source ? { source: e.source } : {})); };
  const wrong = useShared(text => { loadNames(); paste(text); });
  // A target belongs to one share, so it goes when the share changes, but not when the first one is chosen after it.
  const pick = (s: string | null) => {
    if (s && s === symbol) return;
    setEdits(e => { const kept = { ...e }; delete kept.unlisted; if (symbol) delete kept.target; return kept; });
    window.history.pushState(null, '', tipHref(s ?? undefined));
  };
  const share = () => {
    const manual = () => toast('Copy the address bar to share this page');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(window.location.origin + tipHref(symbol!)).then(() => toast('Link copied. It holds the share and none of your answers'), manual);
  };

  const said = signs(tip);
  const loaded = symbol && typeof got === 'object' ? got : null;
  const traded = loaded && 'etf' in loaded ? loaded : null, etf = traded?.etf, found = loaded && !('sme' in loaded) && !('etf' in loaded) ? loaded : null, sme = loaded && 'sme' in loaded ? loaded.sme : null;
  const stock = found?.company.detail.stock;
  const list = found && stock ? facts({
    stock, checks: found.company.checks, trading: found.trading, dates: found.dates, claims: tip.claims, today: todayIST(),
    fin: found.company.failed.includes('results') ? undefined : found.company.fin, events: found.company.failed.includes('filings') ? undefined : found.company.events,
  }) : sme ? smeFacts(sme, tip.claims) : traded ? traded.facts : [];
  // An SME share can go weeks without a trade, so its price always comes with its day.
  const on = sme?.trading ? lateDay(sme.trading.last_day) : etf ? lateDay(etf.price_date) : late?.day ? lateDay(late.day) : null;
  const one = stock ? { name: shortName(stock.name, stock.symbol), full: stock.name ?? stock.symbol, price: stock.price, asOf: found?.trading?.as_of ?? null, tooNew: !!found?.trading && !found.trading.alike }
    : sme ? { name: shortName(sme.name, sme.symbol), full: sme.name ?? sme.symbol, price: sme.price, asOf: sme.trading?.as_of ?? null, tooNew: false }
    : etf ? { name: etf.symbol, full: etf.name, price: etf.price, asOf: etf.as_of, tooNew: false } : null;
  const goal = one && tip.claims.includes('target') ? target(one.price, tip.target, tip.period, found?.trading?.alike, on) : null;
  const old = one ? statedPrice(says, one.price, on) : null;
  const undated = !!read && !read.reading.period && !edits.period;
  const counted = !read ? '' : [`Warning signs found: ${said.length}.`, read.shares ? `Names found: ${read.shares.sure.length + read.shares.ask.length + read.shares.sme.length + read.shares.etfs.length}.` : ''].join(' ').trim();
  const heard = useSettled(counted, 800); // the count changes letter by letter while somebody types
  const promise = one ? promiseTarget(one.price, tip, found?.trading?.alike, goal, on) : null, kept = promised(tip);
  const elsewhere = !!read?.shares && !(read.shares.sure.length + read.shares.ask.length + read.shares.sme.length + read.shares.etfs.length) && (read.shares.missing.length > 0 || !!read.shares.bse);
  const unlisted = (!symbol && (tip.unlisted || elsewhere)) || got === 'unknown';
  const partly = !!found && (found.company.failed.length > 0 || found.trading === undefined);
  const before = useTipsBefore(!!read && message !== EXAMPLE && said.length > 0);
  const waiting = !!symbol && got === 'loading'; // without a share there is nothing to wait for
  const begun = said.length > 0 || unlisted || !!one || !!read;

  return (
    <>
      <PageHeader title="Check a tip" sub="Someone told you to buy a share. See what the message and the figures say before you act on it." action={one ? <Button icon="share" onClick={share}>Share</Button> : undefined} />
      <div className="nx-stack tp">
        <Paste message={message} status={heard} wrong={wrong} onMessage={paste} onNeed={loadNames} />
        {read ? <WhichShare shares={read.shares} names={names} chosen={symbol} onPick={pick} onRetry={loadNames} onNone={tip.unlisted ? undefined : () => setTip(t => ({ ...t, unlisted: true }))} /> : null}
        {read ? <Message tip={tip} list={said} read={read.reading} /> : null}
        <TipForm key={symbol ?? 'none'} read={!!read} symbol={symbol} got={got} tip={tip} onTip={setTip} onPick={pick}
          folded={read ? 'Change what we read, or add what we missed' : symbol ? undefined : 'No message? Answer a few questions instead'} />
        <p className="nx-sr" role="status">{one ? `${one.full}: ${list.filter(f => f.tone === 'look').length} of ${list.length} answers need a closer look.` : ''}</p>
        {read ? null : <Message tip={tip} list={said} read={null} />}
        {unlisted ? <NotOnNse symbol={symbol ?? undefined} /> : null}
        {symbol && got === 'loading' ? <Card><SkeletonRows rows={6} what="its figures" /></Card> : null}
        {got === 'failed' || partly ? <Card><ErrorState title={partly ? 'Some figures didn’t load' : 'The share’s figures didn’t load'} onRetry={retry}>The StockSense server isn’t answering{partly ? ' for everything here' : ''}. What this page says about the message doesn’t need it.</ErrorState></Card> : null}
        {found && stock ? <><InsolvencyBanner stock={stock} /><WatchBanner stock={stock} /></> : null}
        {sme ? <><SmeCard share={sme} /><WatchBanner stock={sme} /></> : null}
        {etf ? <EtfCard etf={etf} /> : null}
        {/* The answer first, then the figures behind it. */}
        {begun && !waiting ? <TheEnd end={ending({ ...tip, unlisted }, list, goal, [...(stock && warns(stock.insolvency) ? [caseWords(stock.insolvency)!.head] : []), ...(old ? [old] : [])], one && !etf ? watchLine((stock ?? sme)?.watch) : undefined)} symbol={found && stock ? stock.symbol : null} loud={stops(tip)} uncovered={!!sme || !!etf || unlisted} /> : null}
        {(read || said.length > 0) && !waiting ? <Reply tip={tip} about={{ name: one?.name ?? null, on: day(todayIST()), price: old, noFiling: list.some(f => f.id === 'claim' && f.tone === 'look'), etf: traded && traded.reply }} /> : null}
        {read ? <OnPhone before={before} /> : null}
        {one ? (
          <Fold label={`The figures behind this: ${list.length} questions about ${one.name}`} less="Hide the figures">
            <div className="nx-stack tp">
            <Facts name={one.name} symbol={stock?.symbol ?? null} list={list} asOf={one.asOf} />
            {goal ? <TargetCard t={goal} period={tip.period} tooNew={one.tooNew} longer={tip.longer} undated={undated} /> : null}
            {promise && kept ? <TargetCard kind="promise" t={promise} period={kept.period} words={kept.words} tooNew={one.tooNew} longer={tip.longer && !kept.words} undated={undated && !kept.words} /> : null}
            </div>
          </Fold>
        ) : null}
        {begun ? <Report list={said} always={!!read} /> : null}
        <Card>
          <Disclosure summary="How this works, and what it can’t know">
            <p>A pasted message is read by a list of rules in your browser. No language model is used. Our server sends one list of company names, the same for everybody, and never gets the message. Closing or reloading the page forgets it.</p>
            <p>The rules look for common wordings, in English, Hinglish and Hindi, and miss many. On {FIRST_COUNT.messages} test messages they hadn’t seen before, they found {FIRST_COUNT.found} of {FIRST_COUNT.signs} signs.</p>
            <p>We can’t see who sent a tip, what they own, or whether anyone is pushing a price. No figure here proves that a tip is honest or that it isn’t. “Look closer” means a figure is unusual or weak, not that something is wrong.</p>
            <p>A typical day’s trading is the middle one of the last 60 trading days, in rupees, with days without a trade counted as nothing. Selling a tenth of a day’s trading is our rule of thumb for not moving the price yourself. We call under ₹1 crore a day little traded.</p>
            <p>For shares on NSE’s SME board we have the price files, the lot sizes and NSE’s watch lists, and nothing else. For shares only on BSE we have nothing.</p>
            <p>Price moves are adjusted for splits, bonuses, rights and demergers, and leave out dividends. The market is the NIFTY 500.</p>
            <p>The count of past rises starts at every month-end since 2011. Shares are grouped by how much of them was traded at that time, because we don’t have their market value for past dates. Delisted companies are included at their last price, so a company that went to nothing after it stopped trading looks a little better than it was. Shares under ₹1 are left out.</p>
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
