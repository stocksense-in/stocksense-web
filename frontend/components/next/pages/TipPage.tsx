'use client';
// Check a tip: what the message says about itself, what the figures say about the share, and what stays unanswered.
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { todayIST } from '@/lib/calendar';
import { shortName } from '@/lib/compare';
import { watchLine } from '@/lib/extraWatch';
import { caseWords, warns } from '@/lib/insolvency';
import { lateDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { ending, facts, NO_TIP, signs, target, tipHref, tipSymbol, type Tip } from '@/lib/tipCheck';
import { PageHeader } from '../shell/Shell';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { ErrorState, SkeletonRows } from '../ui/State';
import { toast } from '../ui/Toast';
import { WatchBanner } from './stock/ExtraWatch';
import { InsolvencyBanner } from './stock/Insolvency';
import { Facts, Message, NotOnNse, TargetCard, TheEnd } from './tip/Answers';
import { TipForm } from './tip/TipForm';
import { useTip } from './tip/useTip';
import './checkup.css'; // the search box's list
import './tip.css';

export function TipPage() {
  const late = useLate();
  const symbol = tipSymbol(useSearchParams());
  const { got, retry } = useTip(symbol);
  const [tip, setTip] = useState<Tip>(NO_TIP);
  // A target belongs to one share, so it goes when the share changes, but not when the first one is chosen after it.
  const pick = (s: string | null) => { setTip(t => ({ ...t, target: symbol ? null : t.target, unlisted: false })); window.history.pushState(null, '', tipHref(s ?? undefined)); };
  const share = () => {
    const manual = () => toast('Copy the address bar to share this page');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(window.location.origin + tipHref(symbol!)).then(() => toast('Link copied. It holds the share and none of your answers'), manual);
  };

  const said = signs(tip);
  const found = symbol && typeof got === 'object' ? got : null;
  const stock = found?.company.detail.stock;
  const list = found && stock ? facts({
    stock, checks: found.company.checks, trading: found.trading, dates: found.dates, claims: tip.claims, today: todayIST(),
    fin: found.company.failed.includes('results') ? undefined : found.company.fin, events: found.company.failed.includes('filings') ? undefined : found.company.events,
  }) : [];
  const goal = stock && tip.claims.includes('target') ? target(stock.price, tip.target, tip.period, found?.trading?.alike, late?.day && lateDay(late.day)) : null;
  const unlisted = (!symbol && tip.unlisted) || got === 'unknown';
  const partly = !!found && (found.company.failed.length > 0 || found.trading === undefined);
  const begun = said.length > 0 || unlisted || !!found;

  return (
    <>
      <PageHeader title="Check a tip" sub="Someone told you to buy a share. See what the message and the figures say before you act on it." action={found ? <Button icon="share" onClick={share}>Share</Button> : undefined} />
      <div className="nx-stack tp">
        <TipForm key={symbol ?? 'none'} symbol={symbol} got={got} tip={tip} onTip={setTip} onPick={pick} />
        <p className="nx-sr" role="status">{found && stock ? `${stock.name ?? symbol}: ${list.filter(f => f.tone === 'look').length} of ${list.length} answers need a closer look.` : ''}</p>
        <Message tip={tip} list={said} />
        {unlisted ? <NotOnNse symbol={symbol ?? undefined} /> : null}
        {symbol && got === 'loading' ? <Card><SkeletonRows rows={6} what="its figures" /></Card> : null}
        {got === 'failed' || partly ? <Card><ErrorState title={partly ? 'Some figures didn’t load' : 'The share’s figures didn’t load'} onRetry={retry}>The StockSense server isn’t answering{partly ? ' for everything here' : ''}. What this page says about the message doesn’t need it.</ErrorState></Card> : null}
        {found && stock ? (
          <>
            <InsolvencyBanner stock={stock} />
            <WatchBanner stock={stock} />
            <Facts name={shortName(stock.name, stock.symbol)} symbol={stock.symbol} list={list} asOf={found.trading?.as_of ?? null} />
            {goal ? <TargetCard t={goal} period={tip.period} tooNew={!!found.trading && !found.trading.alike} /> : null}
          </>
        ) : null}
        {begun ? <TheEnd end={ending({ ...tip, unlisted }, list, goal, stock && warns(stock.insolvency) ? [caseWords(stock.insolvency)!.head] : [], stock ? watchLine(stock.watch) : undefined)} symbol={found && stock ? stock.symbol : null} /> : null}
        <Card>
          <Disclosure summary="How this works, and what it can’t know">
            <p>We can’t see who sent a tip, what they own, or whether anyone is pushing a price. No figure here proves that a tip is honest or that it isn’t. “Look closer” means a figure is unusual or weak, not that something is wrong.</p>
            <p>A typical day’s trading is the middle one of the last 60 trading days, in rupees, with days without a trade counted as nothing. Selling a tenth of a day’s trading is our rule of thumb for not moving the price yourself. We call under ₹1 crore a day little traded.</p>
            <p>Price moves are adjusted for splits, bonuses, rights and demergers, and leave out dividends. The market is the NIFTY 500.</p>
            <p>The count of past rises starts at every month-end since 2011. Shares are grouped by how much of them was traded at that time, because we don’t have their market value for past dates. Delisted companies are included at their last price, so a company that went to nothing after it stopped trading looks a little better than it was. Shares under ₹1 are left out.</p>
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
