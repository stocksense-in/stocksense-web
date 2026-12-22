'use client';
import Link from 'next/link';
import type { ScoreDetail, StockDetail, StockOut } from '@/lib/api';
import { fmtRupees } from '@/lib/api';
import { checklist, practiceHref, sharesFor, tally, type Check, type Status } from '@/lib/checklist';
import { PATHS } from '@/lib/nav';
import { LENDERS, RULES, sizing } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { Badge, type BadgeTone } from '../../ui/Badge';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import type { IconName } from '../../ui/Icon';
import { Skeleton } from '../../ui/State';
import { Facts } from '../../ui/Stat';
import type { CompanyData } from '../StockPage';

export const LOOK: Record<Status, { label: string; tone: BadgeTone; icon: IconName }> = {
  pass: { label: 'Passes', tone: 'ink', icon: 'check' }, watch: { label: 'Look closer', tone: 'brass', icon: 'eye' },
  fail: { label: 'Fails', tone: 'alert', icon: 'alert' }, na: { label: 'Doesn’t apply', tone: 'neutral', icon: 'minus' },
};
const PAPER_CASH = 100_000; // what a Paper Trading portfolio starts with

/** What a beginner should check before buying any share, answered with this company's figures (lib/checklist.ts). */
export function ChecklistPanel({ stock, score, data, available }: { stock: StockOut; score: ScoreDetail; data: CompanyData; available: StockDetail['available'] }) {
  const checks = checklist({ stock, score, fin: data.fin ?? null, holders: data.holders ?? null, events: data.events ?? null, lender: !!stock.sector && LENDERS.has(stock.sector) });
  const waits: Partial<Record<Check['id'], boolean>> = {
    profit: available.financials && data.fin === undefined, promoters: available.holders && data.holders === undefined, filings: !!available.events && data.events === undefined,
  };
  const t = tally(checks.filter(c => !waits[c.id]));
  const said = [`${t.pass} pass`, t.watch ? `${t.watch} need a closer look` : null, t.fail ? `${t.fail} fail` : null, t.na ? `${t.na} don’t apply` : null].filter(Boolean).join(', ');
  return (
    <div className="sp-side">
      <Card>
        <SectionHeader title="Seven questions before you buy" sub={`${said}. They describe the company; whether it suits you is your call.`} />
        <ul className="nx-list sp-checks">
          {checks.map(c => (
            <li key={c.id}>
              <div><h3>{c.question}</h3>{waits[c.id] ? <Skeleton w="80%" /> : <><p>{c.reason}</p>{c.figure !== '—' ? <p className="nx-note">{c.figure.replaceAll(' · ', ', ')}</p> : null}</>}</div>
              {waits[c.id] ? <Skeleton w={84} h={24} /> : <Badge tone={LOOK[c.status].tone} icon={LOOK[c.status].icon}>{LOOK[c.status].label}</Badge>}
            </li>
          ))}
        </ul>
      </Card>
      <HowMuch stock={stock} />
    </div>
  );
}

function HowMuch({ stock }: { stock: StockOut }) {
  const { profile } = useProfile();
  const size = profile ? sizing(profile) : null;
  const price = stock.price;
  const shares = size ? sharesFor(size.perStock, price) : 0;
  const cost = price ? shares * price : 0;
  return (
    <Card tone="brass" className="sp-how">
      <SectionHeader title="How much, if you did" />
      {!size || !profile ? (
        <p>What one share should cost you depends on how much you have and how much risk you can take. <Link href={PATHS.profile}>Save an investment profile</Link> and this works out the amount.</p>
      ) : (
        <>
          <p>Your profile ({RULES[profile.risk].label.toLowerCase()}, {fmtRupees(profile.capital, 0)}) spreads money over {size.holdings} stock{size.holdings === 1 ? '' : 's'}, so that no single one can hurt much.</p>
          <Facts items={[
            { label: 'For each stock', value: fmtRupees(size.perStock, 0) },
            ...(price !== null && shares > 0 ? [{ label: `At ${fmtRupees(price)} a share`, value: `${shares} share${shares === 1 ? '' : 's'}, ${fmtRupees(cost, 0)}` }] : []),
          ]} />
          {price === null ? <p>There is no current price for {stock.symbol}, so the number of shares can’t be worked out.</p>
            : shares === 0 ? <p>One share costs {fmtRupees(price)}, more than that. Even a single share would be a bigger bet than you planned.</p> : null}
          {cost > PAPER_CASH ? <p>Paper Trading starts with {fmtRupees(PAPER_CASH, 0)}, so practise with fewer shares.</p> : null}
        </>
      )}
      <ButtonLink href={practiceHref(stock.symbol, shares > 0 ? shares : null)} iconEnd="arrow-right">Try it in Paper Trading</ButtonLink>
      <p className="nx-note">Virtual money, real prices and charges.</p>
    </Card>
  );
}
