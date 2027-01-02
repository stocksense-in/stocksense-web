'use client';
import { Link } from '../../ui/Link';
import type { ReactNode } from 'react';
import { fmtCrore, type StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { compareHref } from '@/lib/links';
import { badTimes, buysLine, lookCloser, removalWords } from '@/lib/matches';
import { asShown, lateDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profileBook';
import type { Match } from '@/lib/profile';
import { SIZE_WORDS, sizeOf } from '@/lib/screens';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Price } from '../../ui/Price';
import { ScoreTip } from '../screener/ScoreTip';

/** Companies that pass, each with why it is here, what the person's money buys and what would remove it. */
export function MatchList({ title, sub, matches, perStock, noPledges, children }: {
  title: string; sub: string; matches: Match<StockOut>[]; /** For one company; 0 when none of their money is for companies. */ perStock: number; noPledges: boolean; /** Read before the companies, such as the risks. */ children?: ReactNode;
}) {
  if (!matches.length) return null;
  return (
    <Card>
      <SectionHeader title={title} sub={sub} />
      {children}
      <div className="pf-heads" aria-hidden="true"><span>Company</span><span>Why it passes</span><span>Your money</span><span>Score</span></div>
      <ul className="nx-list">
        {matches.map(m => <Row key={m.stock.symbol} match={m} perStock={perStock} noPledges={noPledges} />)}
      </ul>
      <p className="nx-note pf-score-note">The score is out of 100<ScoreTip /></p>
    </Card>
  );
}

function Row({ match: { stock: s, reasons, shares, removal }, perStock, noPledges }: { match: Match<StockOut>; perStock: number; noPledges: boolean }) {
  const size = sizeOf(s.market_cap);
  const late = useLate();
  const buys = { ...buysLine(perStock ? shares : 0, s.price, perStock, late?.day && lateDay(late.day)), ...(perStock ? {} : { sub: '' }) };
  const odd = lookCloser(s, !!s.sector && LENDERS.has(s.sector), perStock);
  return (
    <li className="pf-row">
      <div className="pf-who">
        <Link href={companyHref(s.symbol)} className="sc-name">{s.name ?? s.symbol}</Link>
        <p className="nx-item-sub">{[s.sector_label, size && `${SIZE_WORDS[size]} (${fmtCrore(s.market_cap)})`].filter(Boolean).join(', ')}, <Price value={s.price} /></p>
        <Link href={compareHref([s.symbol])} className="nx-text-link pf-compare">Compare<span className="nx-sr"> {s.name ?? s.symbol} with another company</span></Link>
      </div>
      <div className="pf-why">
        <p className="nx-sr">Passes because:</p>
        <ul>{(reasons.length ? reasons : ['Passes every check for this profile']).map(r => <li key={r}><Icon name="check" size={16} />{r}</li>)}</ul>
        {odd.length ? <ul className="pf-odd" aria-label="Worth a closer look">{odd.map(o => <li key={o}><Icon name="alert" size={16} />{o}</li>)}</ul> : null}
        <p className="nx-note pf-wrong"><strong>What could go wrong:</strong> {badTimes(s)[0].toLowerCase() + badTimes(s).slice(1)}.</p>
      </div>
      <p className="pf-buys"><strong className="nx-num">{buys.main}</strong>{buys.sub ? <small>{buys.sub}</small> : null}</p>
      <p className="pf-score"><small>Score </small><strong className="nx-num">{s.score}</strong></p>
      <div className="pf-exit">
        <Disclosure summary={<>What would remove it<span className="nx-sr">: {s.name ?? s.symbol}</span></>}>
          <p>It drops off this list if any of these happens. The nearest comes first.</p>
          <ul>{removalWords(removal, noPledges).map(r => <li key={r}>{asShown(late, r)}.</li>)}</ul>
        </Disclosure>
      </div>
    </li>
  );
}
