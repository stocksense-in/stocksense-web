// What to settle before money goes into this fund, and what this site can't show, with where the fund company publishes it.
import Link from 'next/link';
import { type FundDetail, kindOf, type Kind, lockIn, sidesHref } from '@/lib/mf';
import { Card, SectionHeader } from '../../ui/Card';
import { minimumNote } from '../plan/FundSheet';

const WAIT: Record<Kind, string> = {
  equity: 'Shares can stay down for years. This kind is for money you won’t need for five years or more.',
  hybrid: 'Part of it is usually in shares, so it can fall too. Leave the money for three years or more.',
  debt: 'It is steadier than shares, but it isn’t a deposit: the value can dip, and nobody guarantees it.',
  other: 'How long depends on what it holds. Gold, overseas and share-based ones can stay down for years.',
};

export function BeforeYouBuy({ f }: { f: FundDetail }) {
  const lock = lockIn(f.category);
  return (
    <Card>
      <SectionHeader title="Before you put money in" />
      <dl className="fb">
        <div><dt>Can this money wait?</dt><dd>{WAIT[f.category === 'Arbitrage' ? 'debt' : kindOf(f)]}{lock ? ` ${lock}` : ''}</dd></div>
        <div><dt>How much to start?</dt><dd>{minimumNote(f, 0, 'monthly') ?? 'Any amount.'}</dd></div>
        <div><dt>Is it the same fund?</dt><dd>Many names are alike. The one on this page says Direct and Growth{f.isin ? <>, and its ISIN is <span className="nx-num">{f.isin}</span></> : ''}.</dd></div>
        <div><dt>Do you own something like it?</dt><dd>Two funds of one kind often hold the same companies. <Link href={sidesHref([f.code])} scroll={false} className="nx-text-link">Put it beside another fund</Link></dd></div>
        <div><dt>What we can’t show you</dt><dd>
          <ul>
            {f.expense_ratio == null ? <li>Its yearly cost (expense ratio)</li> : null}
            <li>What it holds, and how much is in its largest holdings</li>
            <li>What it charges if you leave early (exit load)</li>
            <li>Its risk label (riskometer), and who manages it</li>
          </ul>
          The fund company has to publish these. Look for the monthly factsheet and the scheme information document on the {f.amc} website.
        </dd></div>
      </dl>
    </Card>
  );
}
