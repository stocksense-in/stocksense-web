// What the check-up says about an ETF someone holds: how its price stands to what it holds, how easily it sells, and what it counts as.
import { fmtRupees } from '@/lib/api';
import { easeOf, type EtfQuote, etfSplit, gapLevel, gapWords, holds, size } from '@/lib/etfHeld';
import { fmtDate } from '@/lib/dates';
import { etfHref } from '@/lib/links';
import { ButtonLink } from '../../ui/Button';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { rupees } from './shared';

const PART = { equity: 'shares', debt: 'bonds and cash', gold: 'gold' } as const;

export function EtfPart({ symbol, e, value, closed, retry }: { symbol: string; e: EtfQuote | null | undefined; value: number | null; closed?: string | null; retry: () => void }) {
  if (e === undefined) return <SkeletonRows rows={3} what="the checks" />;
  if (closed) return <section><h3>It no longer trades on NSE</h3><p>Its last day was {fmtDate(closed)}. An ETF that closes pays out the value of its units, and one that joins another is exchanged for units of that one. Look for the fund house’s letter or email about it.</p></section>;
  if (!e) return <ErrorState title="Checks not available" onRetry={retry}>This ETF’s record didn’t load, or it has closed.</ErrorState>;
  const g = e.gap, level = g && gapLevel(g.pct), { split, note } = etfSplit(e), ease = easeOf(e.traded, e.quiet);
  const inside = g && value !== null && g.date === e.price_date ? holds(value, g.pct) : null, apart = inside === null || value === null ? 0 : Math.abs(value - inside);
  const mix = (Object.keys(PART) as (keyof typeof PART)[]).filter(k => split[k]).map(k => PART[k]);
  return (
    <>
      <section>
        <h3>{!g ? 'Is its price near what it holds?' : level === 'near' ? 'Its price is near what it holds' : `Its price was ${gapWords(g.pct)} what it holds`}</h3>
        {!g ? <p>We have no value of its units for a day it was traded on lately, so we can’t say. The exchange shows one while the market is open.</p> : (
          <p>On {fmtDate(g.date)} the price was {Math.abs(g.pct) < 0.005 ? 'the same as the value of a unit' : `${gapWords(g.pct)} the value of a unit`}.{inside !== null && level !== 'near' ? ` So your units hold about ${rupees(inside)}, and would sell for about ${rupees(value!)}.` : ''}
            {level === 'near' ? '' : g.pct > 0 ? ` The extra ${apart ? rupees(apart) : size(g.pct)} can shrink or go at any time.` : ' Selling while the gap is open gives that part away.'}</p>
        )}
      </section>
      {ease === 'easy' ? null : <section><h3>{ease === 'hard' ? 'It can be hard to sell' : 'It sells, but not in large amounts'}</h3><p>On a typical day {e.traded > 0 ? `${rupees(e.traded)} of it changes hands` : 'nobody trades it'}. A limit order names the lowest price you accept.</p></section>}
      <section><h3>How it counts in your mix</h3><p>As {mix.length > 1 ? `half ${mix[0]}, half ${mix[1]}` : mix[0]}, not as one company.{note ? ` ${note}` : ''}</p></section>
      <ButtonLink href={etfHref(symbol)}>Open its page</ButtonLink>
    </>
  );
}

/** Ten units where there was one: a list typed in before that shows a loss of 90% that never happened. */
export function Resplit({ e, gainPct }: { e: EtfQuote; gainPct: number | null }) {
  if (!e.split || gainPct === null || gainPct > -50) return null;
  return <section role="note"><h3>Are these figures from before its split?</h3><p>Each unit was split into several on {fmtDate(e.split)}, and the price fell to match, now {fmtRupees(e.price)}. If your number of units and average price are older than that, this loss isn’t real. Use the ones your broker shows today.</p></section>;
}
