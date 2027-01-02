'use client';
// Check a tip: what the message says about itself, what the figures say about the share, and what stays unanswered.
import { useDeferredValue, useMemo, useState } from 'react';
import { useTipsBefore } from '@/lib/tipCountStore';
import { FIRST_COUNT, NO_TIP, tipHref, tipSymbol, type Tip } from '@/lib/tipStart';
import { FirstVisit, useQuery } from '../Opening';
import { PageHeader } from '../shell/Shell';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { ErrorState, SkeletonRows } from '../ui/State';
import { useLoaded } from '../ui/later';
import { toast } from '../ui/Toast';
import { useSettled } from '../ui/useSettled';
import { EXAMPLE, Paste } from './tip/Paste';
import { TipForm } from './tip/TipForm';
import { useShared } from './tip/useShared';
import { useShareNames } from './tip/useShareNames';
import { useTip } from './tip/useTip';
import './checkup.css'; // the search box's list
import './tip.css';

/** The rules that read a message and judge a share, and everything they find: two thirds of the page. They come with the first touch, or once the page has settled. */
const loadRules = () => import('./tip/rules');

export function TipPage() {
  const symbol = tipSymbol(useQuery());
  const { got, retry } = useTip(symbol);
  // The pasted text is held here and handed only to the rules in lib/. Nothing that talks to the network may take it: see lib/tipPrivacy.test.ts.
  const [message, setMessage] = useState('');
  const { names, load: loadNames } = useShareNames();
  const [edits, setEdits] = useState<Partial<Tip>>({});
  const [touched, setTouched] = useState(false), need = () => { setTouched(true); loadNames(); };
  const begun = !!message.trim() || !!symbol || Object.keys(edits).length > 0;
  const [rules, again] = useLoaded(loadRules, touched || begun);
  const text = useDeferredValue(message); // a very long one takes a moment to read, and typing shouldn't wait for it
  const index = useMemo(() => (rules && typeof names === 'object' ? rules.buildIndex(names) : null), [rules, names]);
  const read = useMemo(() => {
    if (!rules || !text.trim()) return null;
    const p = rules.plain(text), shares = index ? rules.findShares(p, index) : null;
    return { shares, reading: rules.readMessage(p, !!shares && shares.sure.length + shares.ask.length + shares.sme.length + shares.etfs.length > 0) };
  }, [rules, text, index]);
  // The message fills in the answers, and the person's own changes go on top of them.
  const { tip, says } = useMemo((): { tip: Tip; /** The price it gives for the chosen share. */ says: number | null } => {
    if (!rules || !read) return { tip: { ...NO_TIP, ...edits }, says: null };
    const named = [...[...(read.shares?.sure ?? []), ...(read.shares?.sme ?? []), ...(read.shares?.etfs ?? [])].map(s => ({ from: s.from, symbols: [s.share.symbol] })), ...(read.shares?.ask ?? []).map(a => ({ from: a.from, symbols: a.choices.map(c => c.symbol) }))];
    const me = named.find(n => symbol && n.symbols.includes(symbol)), others = named.filter(n => n !== me).map(n => n.from);
    const its = (list?: typeof read.reading.now) => (me || !named.length ? rules.targetFor(read.reading, me?.from ?? -1, others, list) : null);
    return { tip: { ...rules.fromMessage(read.reading, its()), ...edits }, says: me ? its(read.reading.now) : null };
  }, [rules, read, edits, symbol]);
  const setTip = (change: (t: Tip) => Tip) => {
    const next = change(tip);
    setEdits(e => ({ ...e, ...Object.fromEntries((Object.keys(next) as (keyof Tip)[]).filter(k => next[k] !== tip[k]).map(k => [k, next[k]])) }));
  };
  const paste = (text: string) => { setMessage(text); setEdits(e => (e.source ? { source: e.source } : {})); };
  const wrong = useShared(text => { need(); paste(text); });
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

  const said = rules ? rules.signs(tip) : [];
  const counted = !read ? '' : [`Warning signs found: ${said.length}.`, read.shares ? `Names found: ${read.shares.sure.length + read.shares.ask.length + read.shares.sme.length + read.shares.etfs.length}.` : ''].join(' ').trim();
  const heard = useSettled(counted, 800); // the count changes letter by letter while somebody types
  const before = useTipsBefore(!!read && message !== EXAMPLE && said.length > 0);

  return (
    <>
      <PageHeader title="Check a tip" sub="Someone told you to buy a share. See what the message and the figures say before you act on it." action={typeof got === 'object' ? <Button icon="share" onClick={share}>Share</Button> : undefined} />
      <FirstVisit meanwhile={<Card><SkeletonRows rows={5} what="the page" /></Card>}><div className="nx-stack tp">
        <Paste message={message} status={heard} wrong={wrong} onMessage={paste} onNeed={need} />
        {rules && read ? <rules.WhichShare shares={read.shares} names={names} chosen={symbol} onPick={pick} onRetry={loadNames} onNone={tip.unlisted ? undefined : () => setTip(t => ({ ...t, unlisted: true }))} /> : null}
        {rules && read ? <rules.Message tip={tip} list={said} read={read.reading} /> : null}
        <TipForm key={symbol ?? 'none'} read={!!read} symbol={symbol} got={got} tip={tip} onTip={setTip} onPick={pick}
          folded={read ? 'Change what we read, or add what we missed' : symbol ? undefined : 'No message? Answer a few questions instead'} />
        {rules ? <rules.Checked symbol={symbol} got={got} retry={retry} tip={tip} said={said} says={says} read={read} timed={!!edits.period} before={before} />
          : !begun ? null : rules === undefined ? <Card><SkeletonRows rows={5} what="what this page knows" /></Card>
          : <Card><ErrorState title="The part that checks a tip didn’t load" onRetry={again}>Check your connection, then try again. Until then, send no money and share no password or OTP.</ErrorState></Card>}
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
      </div></FirstVisit>
    </>
  );
}
