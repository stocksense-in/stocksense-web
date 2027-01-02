'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { compareHref, parseCompare } from '@/lib/compare';
import { PageHeader } from '../shell/Shell';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Badge';
import { Disclosure } from '../ui/Disclosure';
import { ErrorState, SkeletonRows } from '../ui/State';
import { laterPanel } from '../ui/later';
import { toast } from '../ui/Toast';
import { Chooser } from './compare/Chooser';
import { FigureSections, Questions } from './compare/Figures';
import { Difference, PriceTogether } from './compare/Together';
import { useCompare, type Company } from './compare/useCompare';
import './checkup.css'; // the search box's list
import './compare.css';

/** The sums that divide somebody's money are only for the end of a comparison, so they come beside its figures. */
const withYourMoney = () => import('./compare/WithYourMoney').then(m => m.WithYourMoney);
const WithYourMoney = laterPanel('your money', withYourMoney);

/** Pairs that show what comparing is for. Well-known companies, not picks. */
const EXAMPLES = [
  { label: 'Two IT companies', symbols: ['INFY', 'TCS'] }, { label: 'Two banks', symbols: ['HDFCBANK', 'ICICIBANK'] }, { label: 'A bank and a steelmaker', symbols: ['HDFCBANK', 'TATASTEEL'] },
];

export function ComparePage() {
  const { symbols, bad, extra } = parseCompare(useSearchParams());
  const { got, retry } = useCompare(symbols);
  const heading = useRef<HTMLHeadingElement>(null);
  const [said, setSaid] = useState('');
  const go = (next: string[]) => window.history.pushState(null, '', compareHref(next));

  const some = symbols.length > 0;
  useEffect(() => { if (some) withYourMoney().catch(() => {}); }, [some]);

  const loaded = symbols.map(s => got[s]);
  const companies = loaded.filter((c): c is Company => typeof c === 'object');
  const waiting = loaded.some(c => c === undefined);
  const failed = loaded.includes('failed') || companies.some(c => c.failed.length);
  const share = () => {
    const manual = () => toast('Copy the address bar to share this comparison');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(window.location.href).then(() => toast('Link copied. It opens this same comparison'), manual);
  };

  return (
    <>
      <PageHeader title="Compare companies" sub="Two or three side by side, in the order worth thinking about them." action={companies.length > 1 ? <Button icon="share" onClick={share}>Share</Button> : undefined} />
      <div className="nx-stack cmp">
        <Card aria-labelledby="cmp-pick">
          <h2 id="cmp-pick" ref={heading} tabIndex={-1} className="nx-sr">Companies to compare</h2>
          <p className="nx-sr" role="status">{said}</p>
          <Chooser symbols={symbols} got={got} onAdd={s => { go([...symbols, s]); setSaid(`${s} added`); }}
            onRemove={s => { go(symbols.filter(x => x !== s)); setSaid(`${s} removed`); heading.current?.focus({ preventScroll: true }); }} />
          {bad.length ? <p className="nx-note cmp-gap">Left out of this link because it isn’t an NSE symbol: {bad.join(', ')}.</p> : null}
          {extra.length ? <p className="nx-note cmp-gap">Only three fit side by side, so {extra.join(', ')} {extra.length > 1 ? 'are' : 'is'} left out.</p> : null}
          {symbols.length ? null : (
            <div className="cmp-suggest cmp-gap" role="group" aria-label="Examples">
              <p className="nx-note">Or see how it works with an example</p>
              <div>{EXAMPLES.map(e => <Chip key={e.label} onClick={() => go(e.symbols)}>{e.label}</Chip>)}</div>
            </div>
          )}
        </Card>

        {failed && !waiting ? (
          <Card><ErrorState title={companies.length ? 'Some figures didn’t load' : 'Company data didn’t load'} onRetry={retry}>The StockSense server isn’t answering{companies.length ? ' for everything here. What didn’t load is marked, and isn’t counted against a company' : ''}. Your watchlist and saved data are safe.</ErrorState></Card>
        ) : null}

        {waiting && symbols.length > 1 ? <Card><SkeletonRows rows={6} what="the companies" /></Card>
          : companies.length > 1 ? <Comparison key={companies.map(c => c.side.symbol).join()} companies={companies} />
          : companies.length === 1 && symbols.length === 1 ? <p className="nx-note">Add one more company to see them side by side. One doing the same kind of work makes the fairest comparison.</p> : null}
      </div>
    </>
  );
}

function Comparison({ companies }: { companies: Company[] }) {
  return (
    <>
      <Difference companies={companies} />
      <FigureSections companies={companies} only="business" />
      <FigureSections companies={companies} only="owners" />
      <PriceTogether companies={companies} />
      <Questions companies={companies} />
      <WithYourMoney companies={companies} />
      <Card>
        <Disclosure summary="How this works">
          <p>A company is marked as ahead on a figure only when the gap is more than small change and the figure means the same for all of them. Margins, debt and P/E are compared only within a sector. Return on equity and growth are compared across sectors, but never between a lender and other companies.</p>
          <p>Nothing is added up, because no sum of these figures says which company suits you. A figure that isn’t reported is left out and never counts against a company.</p>
          <p>Sales growth comes from the yearly results each company filed, in rupees, so it can differ a little from the figure in its score.</p>
        </Disclosure>
      </Card>
    </>
  );
}
