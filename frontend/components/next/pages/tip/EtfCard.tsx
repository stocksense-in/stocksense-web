'use client';
import { type EtfDetail, followed, followWords, gapWords } from '@/lib/etf';
import { etfHref } from '@/lib/links';
import { day } from '@/lib/tipCheck';
import { Card, SectionHeader } from '../../ui/Card';
import { Link } from '../../ui/Link';

/** Two or three figures here; the rest is on the ETF's own page. */
export function EtfCard({ etf: e }: { etf: EtfDetail }) {
  return (
    <Card tone="brass" aria-labelledby="tip-etf">
      <SectionHeader id="tip-etf" title={`${e.symbol} is an ETF, not a company’s share`} />
      <div className="nx-prose tp-prose">
        <p>{followWords(e)} A tip on it is really a guess about {followed(e)}.</p>
        {e.gap ? <p>Look at the price first: on {day(e.gap.date)} it was <strong>{gapWords(e.gap.pct)}</strong> {Math.abs(e.gap.pct) < 0.005 ? 'as' : ''} what it holds.</p> : null}
        <p className="nx-alone"><Link href={etfHref(e.symbol)} className="nx-text-link">Everything we have on this ETF</Link></p>
      </div>
    </Card>
  );
}
