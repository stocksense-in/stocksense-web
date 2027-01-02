'use client';
// What comes of a tip: the signs in the message, the share's figures, what is known at the end, and an answer for the group. The page loads it
// with the first touch (tip/rules.ts).
import { todayIST } from '@/lib/calendar';
import { shortName } from '@/lib/compare';
import { watchLine } from '@/lib/extraWatch';
import { caseWords, warns } from '@/lib/insolvency';
import { lateDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { day, ending, facts, promised, promiseTarget, smeFacts, statedPrice, stops, target, type Sign, type Tip } from '@/lib/tipCheck';
import type { Reading } from '@/lib/tipMessage';
import type { Shares } from '@/lib/findShare';
import { Card } from '../../ui/Card';
import { Fold } from '../../ui/Fold';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { WatchBanner } from '../stock/ExtraWatch';
import { InsolvencyBanner } from '../stock/Insolvency';
import { Facts, Message, NotOnNse, Report, SmeCard, TargetCard, TheEnd } from './Answers';
import { EtfCard } from './LaterEtf';
import { OnPhone } from './OnPhone';
import { Reply } from './Reply';
import type { LoadedShare } from './useTip';

/** `said`: the signs in it. `says`: the price it gives for the chosen share. `timed`: the person chose the time themselves. `before`: tips checked earlier. */
export function Checked({ symbol, got, retry, tip, said, says, read, timed, before }: {
  symbol: string | null; got: LoadedShare; retry: () => void; tip: Tip; said: Sign[]; says: number | null; read: { shares: Shares | null; reading: Reading } | null; timed: boolean; before: number;
}) {
  const late = useLate();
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
  const undated = !!read && !read.reading.period && !timed;
  const promise = one ? promiseTarget(one.price, tip, found?.trading?.alike, goal, on) : null, kept = promised(tip);
  const elsewhere = !!read?.shares && !(read.shares.sure.length + read.shares.ask.length + read.shares.sme.length + read.shares.etfs.length) && (read.shares.missing.length > 0 || !!read.shares.bse);
  const unlisted = (!symbol && (tip.unlisted || elsewhere)) || got === 'unknown';
  // No company in it, as in a call that asks for an OTP: then what comes next isn't about a share.
  const nameless = !symbol && !unlisted && (!read || (!!read.shares && !(read.shares.sure.length + read.shares.ask.length + read.shares.sme.length + read.shares.etfs.length)));
  const partly = !!found && (found.company.failed.length > 0 || found.trading === undefined);
  const waiting = !!symbol && got === 'loading'; // without a share there is nothing to wait for
  const begun = said.length > 0 || unlisted || !!one || !!read;

  return (
    <>
      <p className="nx-sr" role="status">{one ? `${one.full}: ${list.filter(f => f.tone === 'look').length} of ${list.length} answers need a closer look.` : ''}</p>
      {read ? null : <Message tip={tip} list={said} read={null} />}
      {unlisted ? <NotOnNse symbol={symbol ?? undefined} /> : null}
      {symbol && got === 'loading' ? <Card><SkeletonRows rows={6} what="its figures" /></Card> : null}
      {got === 'failed' || partly ? <Card><ErrorState title={partly ? 'Some figures didn’t load' : 'The share’s figures didn’t load'} onRetry={retry}>The StockSense server isn’t answering{partly ? ' for everything here' : ''}. What this page says about the message doesn’t need it.</ErrorState></Card> : null}
      {found && stock ? <><InsolvencyBanner stock={stock} /><WatchBanner stock={stock} /></> : null}
      {sme ? <><SmeCard share={sme} /><WatchBanner stock={sme} /></> : null}
      {etf ? <EtfCard etf={etf} /> : null}
      {/* The answer first, then the figures behind it. */}
      {begun && !waiting ? <TheEnd end={ending({ ...tip, unlisted }, list, goal, [...(stock && warns(stock.insolvency) ? [caseWords(stock.insolvency)!.head] : []), ...(old ? [old] : [])], one && !etf ? watchLine((stock ?? sme)?.watch) : undefined, nameless)} tip={tip} nameless={nameless} ipo={!!read?.reading.ipo} symbol={found && stock ? stock.symbol : null} loud={stops(tip)} uncovered={!!sme || !!etf || unlisted} /> : null}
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
    </>
  );
}
