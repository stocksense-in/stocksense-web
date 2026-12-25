// What became of a company whose symbol no longer trades: on its page, and beside it where someone has chosen it.
import { Fragment } from 'react';
import { companyHref } from '@/lib/company';
import { type Became, becameParts, heldText } from '@/lib/oldSymbol';
import { ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { Link } from '../../ui/Link';
import '../insolvency.css';

export function BecameSentence({ b }: { b: Became }) {
  return (
    <>{becameParts(b).map((p, i) => (
      <Fragment key={i}>{typeof p === 'string' ? p : p.page ? <><Link href={companyHref(p.symbol)} className="nx-text-link">{p.name}</Link> ({p.symbol})</> : `${p.name} (${p.symbol}, which we don’t cover yet)`}</Fragment>
    ))}</>
  );
}

export function BecameCard({ b }: { b: Became }) {
  const pages = b.into.filter(c => c.page);
  return (
    <Card aria-labelledby="became-title" className="sp-case">
      <Icon name="info" />
      <div>
        <h2 id="became-title">{b.symbol} no longer trades on NSE</h2>
        <p><BecameSentence b={b} /></p>
        <p className="nx-note">{heldText(b)}</p>
        {pages.length ? <div className="nx-row sp-became">{pages.map(c => <ButtonLink key={c.symbol} href={companyHref(c.symbol)} size="sm">Open {c.symbol}</ButtonLink>)}</div> : null}
      </div>
    </Card>
  );
}
