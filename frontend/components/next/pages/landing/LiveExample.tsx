'use client';
// One real company's P/E, read on the rule beside the largest companies in its industry.
import { useEffect, useState } from 'react';
import type { LearnMetrics } from '@/lib/api';
import { api } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { costOfProfit, EXAMPLES, MARKS, marksWords, readExample, ruleTicks, SAMPLE, whereItSits, type Example, type ExampleSymbol } from '@/lib/landing';
import { position } from '@/lib/viz';
import { lateNotice } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { ButtonLink } from '../../ui/Button';
import { Loading, Skeleton } from '../../ui/State';
import { Segmented } from '../../ui/Tabs';

/** Past this, a visitor sees the made-up example instead of waiting; live figures still replace it. */
const PATIENCE = 6000;

export function LiveExample() {
  const prices = useLate();
  const [symbol, setSymbol] = useState<ExampleSymbol>(EXAMPLES[0].symbol);
  const [read, setRead] = useState<Partial<Record<ExampleSymbol, Example | null>>>({});
  const [slow, setSlow] = useState(false);
  const company = EXAMPLES.find(e => e.symbol === symbol)!;
  const loaded = read[symbol] !== undefined;

  useEffect(() => {
    if (loaded) return;
    const ctl = new AbortController();
    const late = setTimeout(() => setSlow(true), PATIENCE);
    const { sector, short } = company;
    Promise.all([api.screen({ sector, sort: 'market_cap', order: 'desc', page_size: MARKS }, ctl.signal), api.learn(sector, ctl.signal)])
      .then(([page, guide]: [Awaited<ReturnType<typeof api.screen>>, LearnMetrics | null]) => {
        if (ctl.signal.aborted) return;
        clearTimeout(late);
        setSlow(false);
        setRead(r => ({ ...r, [symbol]: readExample(short, symbol, page?.results, guide) }));
      });
    return () => { clearTimeout(late); ctl.abort(); };
  }, [symbol, company, loaded]);

  const live = read[symbol];
  const anyLive = Object.values(read).some(Boolean);
  const e = live ?? (loaded || slow ? SAMPLE : null);
  const made = e === SAMPLE;

  return (
    <section className="lp-example" aria-labelledby="lp-example">
      <div className="lp-in">
        <div className="lp-example-head">
          <h2 id="lp-example">See one number explained</h2>
          {made && !anyLive ? <p className="lp-made">Example figures. {prices ? 'The real' : 'Live'} ones aren’t loading right now.</p>
            : <Segmented label="Company" value={symbol} onChange={setSymbol} options={EXAMPLES.map(x => ({ id: x.symbol, label: x.short }))} />}
        </div>
        {prices && !made ? <p className="lp-made lp-late">{lateNotice(prices)}</p> : null}
        {e ? <Reading e={e} made={made} symbol={symbol} /> : (
          <Loading what="an example">
            <div className="lp-wait"><Skeleton w="min(100%, 560px)" h={36} /><Skeleton w="min(80%, 420px)" h={20} /><Skeleton h={148} /></div>
          </Loading>
        )}
      </div>
    </section>
  );
}

function Reading({ e, made, symbol }: { e: Example; made: boolean; symbol: string }) {
  return (
    <>
      <div className="lp-reading">
        <div role="status">
          <p className="lp-says">You pay <strong>{costOfProfit(e.pe)}</strong> for each ₹1 of {made ? 'this company’s' : `${e.name}’s`} yearly profit.</p>
          <p className="lp-sits">{whereItSits(e)}</p>
        </div>
        <div className="lp-teach">
          <p>This is the P/E ratio. The same P/E can be high for a bank and usual for a software company, so we always show the range.</p>
          {made ? null : <ButtonLink href={companyHref(symbol)} variant="quiet" size="sm" iconEnd="arrow-right">See all six numbers for {e.name}</ButtonLink>}
        </div>
      </div>
      <Rule e={e} />
    </>
  );
}

function Rule({ e }: { e: Example }) {
  const at = position(e.pe, 0, e.end), left = position(e.low, 0, e.end), right = position(e.high, 0, e.end);
  const marks = marksWords(e);
  return (
    <figure className="lp-rule">
      <div role="img" aria-label={`A scale from 0 to ${e.end}. ${e.name} is at ${e.pe.toFixed(1)}. The middle half of ${e.group} run from ${Math.round(e.low)} to ${Math.round(e.high)}.`}>
        <div className="lp-flag-line"><span className="lp-flag" style={{ left: `${at}%`, transform: `translateX(-${at}%)` }}>{e.name} <b>{e.pe.toFixed(1)}</b></span></div>
        <div className="lp-field">
          <svg viewBox={`0 0 ${e.end} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={e.marks.map(v => `M${v} 0V1`).join('')} vectorEffect="non-scaling-stroke" /></svg>
          <span className="lp-band" style={{ left: `${left}%`, width: `${right - left}%` }} />
          <span className="lp-needle" style={{ left: `${at}%` }} />
        </div>
        <div className="lp-ticks">{ruleTicks(e.end).map(t => <span key={t} style={{ left: `${position(t, 0, e.end)}%` }}>{t}</span>)}</div>
      </div>
      <figcaption>
        <span className="lp-key-band">The middle half of {e.group}</span>
        {marks ? <span className="lp-key-mark">{marks}</span> : null}
      </figcaption>
    </figure>
  );
}
