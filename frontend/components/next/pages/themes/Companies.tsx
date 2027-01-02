'use client';
import { Link } from '../../ui/Link';
import { type ReactNode, useState } from 'react';
import { fmtCrore, type ThemeCompany, type ThemeEvidence } from '@/lib/api';
import { compareHref, practiceHref } from '@/lib/links';
import { companyHref } from '@/lib/company';
import { buysLine, lookCloser } from '@/lib/matches';
import { lateDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profileBook';
import { sellWords } from '@/lib/sellWords';
import { rupees } from '@/lib/inr';
import { filedOn, KIND_WORDS, oldNews, orderWords, shareWords } from '@/lib/themes';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Price } from '../../ui/Price';
import { WatchTag } from '../stock/ExtraWatch';
import { InsolvencyTag } from '../stock/Insolvency';
import { ScoreTip } from '../screener/ScoreTip';

const FIRST = 8;

/** One size of company: each with the filing that puts it here, how much of the business that is, and today's figures. */
export function Companies({ title, sub, members, perStock, amount = null, today, children }: {
  title: string; sub: string; members: ThemeCompany[]; perStock: number | null; /** All they have, for when no part of it should go into one company. */ amount?: number | null; today: string; /** Read before the companies, such as the risks. */ children?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? members : members.slice(0, FIRST);
  return (
    <Card>
      <SectionHeader title={title} sub={sub} />
      {children}
      <div className="th-cols" aria-hidden="true"><span>Company</span><span>In its own words</span><span>How much of the business</span><span>Score</span></div>
      <ul className="nx-list">{shown.map(m => <Row key={m.stock.symbol} m={m} perStock={perStock} amount={amount} today={today} />)}</ul>
      {members.length > shown.length ? <div className="th-more"><Button size="sm" onClick={() => setAll(true)}>Show {members.length - shown.length} more</Button></div> : null}
      <p className="nx-note pf-score-note">The score is out of 100<ScoreTip /></p>
    </Card>
  );
}

function Row({ m, perStock, amount, today }: { m: ThemeCompany; perStock: number | null; amount: number | null; today: string }) {
  const s = m.stock;
  const name = s.name ?? s.symbol;
  const share = shareWords(m), order = orderWords(m.order);
  const shares = perStock !== null && s.price ? Math.floor(perStock / s.price) : 0;
  const late = useLate();
  const buys = perStock !== null ? buysLine(shares, s.price, perStock, late?.day && lateDay(late.day)) : null;
  const dear = perStock === null && amount !== null && s.price !== null && s.price > amount; // the rest of the page says why no part of it should go here
  const sell = m.trading ? sellWords(m.trading.typical) : null;
  const lender = !!s.sector && LENDERS.has(s.sector);
  const old = oldNews(m.latest, today);
  const care = [
    ...(sell?.care ? [sell.text] : []),
    ...(m.red_flags ? [`${m.red_flags} red-flag ${m.red_flags === 1 ? 'filing' : 'filings'} in the past year, such as a default or an auditor resigning`] : []),
    ...(s.pe === null ? ['No P/E, usually because it made a loss'] : []),
    ...(!lender && s.de !== null && s.de > 1.5 ? [`Debt is ${s.de.toFixed(1)}× its equity`] : []),
    ...lookCloser(s, lender),
    ...(old ? [old] : []),
  ];
  const [first, ...rest] = m.evidence;
  return (
    <li className="th-row">
      <div className="th-who">
        <Link href={companyHref(s.symbol)} className="sc-name">{name}</Link>
        <InsolvencyTag stock={s} />
        <WatchTag stock={s} />
        <p className="nx-item-sub">Worth {fmtCrore(s.market_cap)}, <Price value={s.price} />{s.pe !== null ? <>, P/E {s.pe.toFixed(0)}×</> : null}</p>
        {buys ? <p className="nx-item-sub">{shares < 1 && buys.sub ? `${buys.main}, ${buys.sub.toLowerCase()} for one company` : buys.main}</p> : dear ? <p className="nx-item-sub">One share costs more than your {rupees(amount)}</p> : null}
        <p className="th-links">
          <Link href={compareHref([s.symbol])} className="nx-text-link">Compare<span className="nx-sr"> {name} with another company</span></Link>
          <Link href={practiceHref(s.symbol, shares > 0 ? shares : null)} className="nx-text-link">Practise<span className="nx-sr"> buying {name}</span></Link>
        </p>
      </div>
      <div className="th-why">
        {first ? <Quote e={first} name={name} /> : null}
        {rest.length || m.filings > m.evidence.length ? (
          <Disclosure summary={<>More evidence<span className="nx-sr"> for {name}</span></>}>
            {rest.map(e => <Quote key={e.date + e.quote} e={e} name={name} />)}
            {m.filings > m.evidence.length ? <p className="nx-note">{m.filings} filings in three years show it, the newest on {filedOn(m.latest)}.</p> : null}
          </Disclosure>
        ) : null}
      </div>
      <div className="th-share">
        <p><strong>{share.main}</strong>{share.sub ? <small>{share.sub}</small> : null}</p>
        {order ? <p className="th-order">{order}</p> : null}
        {care.length ? <ul className="th-care" aria-label="Worth a closer look">{care.map(c => <li key={c}><Icon name="alert" size={16} />{c}</li>)}</ul> : null}
      </div>
      <p className="th-score"><small>Score </small><strong className="nx-num">{s.score ?? '–'}</strong>{s.score === null ? <span className="nx-sr"> not scored yet</span> : null}</p>
    </li>
  );
}

function Quote({ e, name }: { e: ThemeEvidence; name: string }) {
  return (
    <figure className="th-quote">
      <blockquote>“{e.quote}”</blockquote>
      <figcaption>{KIND_WORDS[e.kind] ?? 'Its filing'}. {e.source}, {filedOn(e.date)}.{' '}
        {e.link ? <a href={e.link} target="_blank" rel="noreferrer" className="nx-text-link">Open the filing<span className="nx-sr"> from {name} of {filedOn(e.date)}, in a new tab</span></a> : null}
      </figcaption>
    </figure>
  );
}
