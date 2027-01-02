// What to settle before money goes into this fund, and what this site can't show, with where the fund company publishes it.
import Link from 'next/link';
import { endNote, waitFor } from '@/lib/fundTime';
import { type FundDetail, kindOf, lockIn, sidesHref } from '@/lib/mf';
import { Card, SectionHeader } from '../../ui/Card';
import { minimumNote } from '../plan/FundSheet';

export function BeforeYouBuy({ f }: { f: FundDetail }) {
  const lock = lockIn(f.category);
  return (
    <Card>
      <SectionHeader title="Before you put money in" />
      <dl className="fb">
        <div><dt>Can this money wait?</dt><dd>{[waitFor(f).text, endNote(f, f.nav_date), lock].filter(Boolean).join(' ')}</dd></div>
        <div><dt>How much to start?</dt><dd>{minimumNote(f, 0, 'monthly') ?? 'Any amount.'}</dd></div>
        <div><dt>Is it the same fund?</dt><dd>Many names are alike. The one on this page says Direct and Growth{f.isin ? <>, and its ISIN is <span className="nx-num">{f.isin}</span></> : ''}.</dd></div>
        <div><dt>Do you own something like it?</dt><dd>{kindOf(f) === 'debt' ? 'Two bond funds of one kind often lend to the same borrowers.' : 'Two funds of one kind often hold much the same things.'} <Link href={sidesHref([f.code])} scroll={false} className="nx-text-link">Put it beside another fund</Link></dd></div>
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
