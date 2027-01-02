'use client';
// What there is to look at before selling an ETF: how far its units and its price moved, the gap between the two, and how easily it sells.
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { type EtfDetail, followWords, gapSaid, sellSaid } from '@/lib/etf';
import { gapLevel } from '@/lib/etfHeld';
import { etfHref } from '@/lib/links';
import { fundMoves, fundMovesText } from '@/lib/sell';
import { Link } from '../../ui/Link';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import type { SellStep } from './parts';

function useEtf(symbol: string | undefined) {
  const [e, setE] = useState<EtfDetail | null | undefined>(undefined), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!symbol) return;
    const ctl = new AbortController();
    api.etf(symbol, ctl.signal).then(d => { if (!ctl.signal.aborted) setE(d); });
    return () => ctl.abort();
  }, [symbol, attempt]);
  return { e, retry: () => { setE(undefined); setAttempt(a => a + 1); } };
}

export function EtfFacts({ s, from }: Pick<SellStep, 's'> & { from: { day: string; words: string } }) {
  const { e, retry } = useEtf(s.what.symbol);
  if (e === undefined) return <Loading what="how the ETF has done"><Skeleton h={20} /><Skeleton w="80%" h={20} /></Loading>;
  if (e === null) return <ErrorState title="The ETF’s figures didn’t load" onRetry={retry}>You can go on without them. What you typed is safe.</ErrorState>;
  const moved = e.pays_out ? [] : fundMovesText(fundMoves({ weekly: e.navs.map(([date, nav]) => ({ date, nav })) }, from.day), from.words), gap = gapSaid(e);
  return (
    <div className="nx-stack se-facts">
      <section><h3>What it holds</h3><p>{followWords(e)}</p>{moved.map(x => <p key={x}>{x}</p>)}</section>
      {gap ? <section><h3>{gap.title}</h3>{gap.text.map(x => <p key={x}>{x}</p>)}</section> : null}
      <p className="se-more"><Link className="nx-text-link" href={etfHref(e.symbol)}>Everything we have on this ETF</Link></p>
    </div>
  );
}

/** Beside the practice order: what its price and its buyers are like. */
export function EtfSelling({ s }: Pick<SellStep, 's'>) {
  const { e } = useEtf(s.what.symbol), sell = e ? sellSaid(e.traded) : null, gap = e && e.gap && gapLevel(e.gap.pct) !== 'near' ? gapSaid(e) : null;
  return (
    <section className="tx-wait" aria-live="polite">
      {sell ? <p><strong>{sell.title}.</strong> {sell.text.join(' ')}</p> : null}
      {gap ? <p><strong>{gap.title}.</strong> {gap.text[0]}</p> : null}
      <p>Units of an ETF are sold on the exchange as shares are, so the screen below is the same and says “shares”.</p>
    </section>
  );
}
