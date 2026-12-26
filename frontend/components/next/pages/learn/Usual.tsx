'use client';
// What is usual for a metric, in the whole market and in each kind of business. The server hands the figures down, except for
// the P/E: it moves with prices, so the browser asks for it, and says which day's prices it is from.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, type SectorSpread, type UsualMetric } from '@/lib/api';
import { basis, belowZero, between, byMiddle, exact, KIND_WORDS, METRIC_PAGES, movesWithPrices, usualWords } from '@/lib/metricPages';
import { pageHref } from '@/lib/nav';
import { dated, longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import type { MetricKey } from '@/lib/types';
import { position } from '@/lib/viz';
import { useKnown } from '../../known';
import { Card, SectionHeader } from '../../ui/Card';
import { Link } from '../../ui/Link';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { RangeRule } from './RangeRule';

const never = () => () => {};

export function Usual({ k }: { k: MetricKey }) {
  const known = useKnown()?.usual ?? null;
  const [asked, setAsked] = useState<UsualMetric | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const running = useSyncExternalStore(never, () => true, () => false);
  const late = useLate();
  const priced = movesWithPrices(k);
  const u = known ?? asked;

  useEffect(() => {
    if (known) return;
    const ctl = new AbortController();
    api.usualMetric(k, ctl.signal).then(r => { if (!ctl.signal.aborted) setAsked(r); });
    return () => ctl.abort();
  }, [k, known, attempt]);

  const words = usualWords(k, u), zero = u ? belowZero(k, u.below_zero) : null, e = u?.everyone;
  const prices = !priced ? '' : late?.day ? `The share prices in it are the closing prices of ${longDay(late.day)}, and the profits are those filed by then. ` : late ? '' : 'The share prices in it are the latest we have. ';
  return (
    <Card aria-labelledby="mp-usual">
      <SectionHeader id="mp-usual" title="What is usual" sub="Usual isn’t the same as good. It says what other companies manage." />
      {u && e && words ? (
        <div className="nx-stack mp-usual">
          <p>{words}{zero ? ` ${zero}` : ''}</p>
          <div className="lm-range"><RangeRule k={k} low={e.p25} high={e.p75} mid={e.median} /></div>
          {u.groups.length ? <><h3 className="mp-h">By kind of business</h3><Kinds k={k} groups={u.groups} /></> : null}
          {METRIC_PAGES[k].counted ? <p className="nx-note">{METRIC_PAGES[k].counted}</p> : null}
          <p className="nx-note">{prices}{basis(k, u, priced && !!late)}{u.groups.length ? ' Kinds of business with fewer than ten companies are left out.' : ' No kind of business has ten companies here, too few to say what is usual in one.'}</p>
          <p className="nx-alone"><Link className="nx-text-link" href={pageHref('learn', `#${k}`)}>Try it on three companies of one kind</Link></p>
        </div>
      ) : (
        <div className="mp-wait">
          {priced ? <p className="nx-prose">A P/E moves with the share price every day, so {dated(late, 'today’s usual ones aren’t', d => `the usual ones (here of ${d}) aren’t`, 'the usual ones aren’t')} part of this page’s text. They are fetched when you open it.</p> : null}
          {!running ? <p className="nx-note">The figures load with JavaScript. Everything else on this page is here without it.</p>
            : asked === undefined ? <SkeletonRows rows={5} what="what is usual" />
            : asked ? <p className="nx-note">There are no {priced ? 'share prices old enough to show, so no P/E' : 'figures to show'} right now.</p>
            : <ErrorState title="We couldn’t load what is usual" onRetry={() => { setAsked(undefined); setAttempt(a => a + 1); }}>The explanation is all here.</ErrorState>}
        </div>
      )}
    </Card>
  );
}

/** Each kind of business on one scale. The bar repeats the two columns beside it, so it is only for the eye. */
function Kinds({ k, groups }: { k: MetricKey; groups: SectorSpread[] }) {
  const rows = byMiddle(groups);
  const min = Math.min(0, ...rows.map(g => g.p25)), max = Math.max(...rows.map(g => g.p75));
  const at = (v: number) => position(v, min, max);
  return (
    <table className="mp-kinds">
      <caption className="nx-sr">What is usual in each kind of business, from the highest middle company to the lowest</caption>
      <thead><tr><th scope="col">Kind of business</th><td className="mp-bar" /><th scope="col">Middle one</th><th scope="col">Half are between</th></tr></thead>
      <tbody>
        {rows.map(g => (
          <tr key={g.sector}>
            <th scope="row">{g.label}<small>{KIND_WORDS[g.sector] ? `${KIND_WORDS[g.sector]}. ` : ''}<span className="nx-num">{g.companies} companies</span></small></th>
            <td className="mp-bar" aria-hidden="true"><span className="nx-rule-track"><span className="nx-rule-band" style={{ left: `${at(g.p25)}%`, width: `${at(g.p75) - at(g.p25)}%` }} /><span className="nx-rule-mid" style={{ left: `${at(g.median)}%` }} /></span></td>
            <td className="nx-num"><strong>{exact(k, g.median)}</strong></td>
            <td className="nx-num">{between(k, g)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
