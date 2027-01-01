'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { ScoreDetail, StockDetail, StockOut } from '@/lib/api';
import { fmtRupees } from '@/lib/api';
import { checklist, notKnown, practiceHref, sharesFor, tally, type Check, type Status } from '@/lib/checklist';
import { pageHref, PATHS } from '@/lib/nav';
import { eachStock, LENDERS, misses, RULES, sizing } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { Badge, type BadgeTone } from '../../ui/Badge';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import type { IconName } from '../../ui/Icon';
import { Skeleton } from '../../ui/State';
import { Facts } from '../../ui/Stat';
import { ProfileSheet } from '../profile/ProfileSheet';
import type { CompanyData } from '../StockPage';

export const LOOK: Record<Status, { label: string; tone: BadgeTone; icon: IconName }> = {
  pass: { label: 'Passes', tone: 'ink', icon: 'check' }, watch: { label: 'Look closer', tone: 'brass', icon: 'eye' },
  fail: { label: 'Fails', tone: 'alert', icon: 'alert' }, na: { label: 'Doesn’t apply', tone: 'neutral', icon: 'minus' },
};
const UNKNOWN = { ...LOOK.na, label: 'Not known' };
const PAPER_CASH = 100_000; // what a practice portfolio starts with

/** What a beginner should check before buying any share, answered with this company's figures (lib/checklist.ts). */
export function ChecklistPanel({ stock, score, data, available }: { stock: StockOut; score: ScoreDetail; data: CompanyData; available: StockDetail['available'] }) {
  const checks = checklist({ stock, score, fin: data.fin ?? null, holders: data.holders ?? null, events: data.events ?? null, lender: !!stock.sector && LENDERS.has(stock.sector) });
  const waits: Partial<Record<Check['id'], boolean>> = {
    profit: available.financials && data.fin === undefined, promoters: available.holders && data.holders === undefined, filings: !!available.events && data.events === undefined,
  };
  const answered = checks.filter(c => !waits[c.id]), open = answered.filter(c => notKnown(c, stock)).length;
  const t = tally(answered), apart = t.na - open;
  const look = (c: Check) => (notKnown(c, stock) ? UNKNOWN : LOOK[c.status]);
  const said = [`${t.pass} ${t.pass === 1 ? 'passes' : 'pass'}`, t.watch ? `${t.watch} ${t.watch === 1 ? 'needs' : 'need'} a closer look` : null, t.fail ? `${t.fail} ${t.fail === 1 ? 'fails' : 'fail'}` : null, open ? `${open} can’t be answered` : null, apart ? `${apart} ${apart === 1 ? 'doesn’t' : 'don’t'} apply` : null].filter(Boolean).join(', ');
  return (
    <div className="sp-side">
      <Card>
        <SectionHeader title="Seven questions before you buy" sub={`${said}. They describe the company; whether it suits you is your call.`} />
        <ul className="nx-list sp-checks">
          {checks.map(c => (
            <li key={c.id}>
              <div><h3>{c.question}</h3>{waits[c.id] ? <Skeleton w="80%" /> : <><p>{c.reason}</p>{c.figure !== '—' ? <p className="nx-note">{c.figure.replaceAll(' · ', ', ')}</p> : null}</>}</div>
              {waits[c.id] ? <Skeleton w={84} h={24} /> : <Badge tone={look(c).tone} icon={look(c).icon}>{look(c).label}</Badge>}
            </li>
          ))}
        </ul>
        <p className="nx-note">New to reading figures? <Link className="nx-text-link" href={pageHref('spot')}>Practise on real companies from the past</Link>.</p>
      </Card>
      <HowMuch stock={stock} />
    </div>
  );
}

function HowMuch({ stock }: { stock: StockOut }) {
  const late = useLate();
  const { profile } = useProfile();
  const [asking, setAsking] = useState(false);
  const size = profile && eachStock(profile) !== null ? sizing(profile) : null;
  const off = size && profile ? misses(stock, profile) : [];
  const price = stock.price;
  const shares = size ? sharesFor(size.perStock, price) : 0;
  const cost = price ? shares * price : 0;
  return (
    <Card tone="brass" className="sp-how">
      <SectionHeader title="How much, if you did" />
      {!size || !profile ? (
        <>
          <p>How much to put in one company depends on how much you have and how you’d take a fall.</p>
          <div><Button aria-haspopup="dialog" onClick={() => setAsking(true)}>Work out my amount</Button></div>
        </>
      ) : (
        <>
          {size.holdings > 1
            ? <p>Your profile ({RULES[profile.risk].label.toLowerCase()}, {fmtRupees(profile.capital, 0)}) spreads money over {size.holdings} companies, so that no single one can hurt much.</p>
            : <p>Your profile has {fmtRupees(profile.capital, 0)} for shares. That is too little to spread, so all of it would ride on one company. <Link href={pageHref('funds', '?category=Index+Fund+(Equity)')}>An index fund</Link> spreads the same money over 50 or more.</p>}
          {off.length ? <p><strong>It doesn’t pass your profile’s checks:</strong> {off.join('; ')}. <Link href={PATHS.premium}>See companies that do</Link></p> : null}
          <Facts items={[
            { label: size.holdings > 1 ? 'For each company' : 'For one company', value: fmtRupees(size.perStock, 0) },
            ...(price !== null && shares > 0 ? [{ label: `At ${fmtRupees(price)} a share`, value: `${shares} share${shares === 1 ? '' : 's'}, ${fmtRupees(cost, 0)}` }] : []),
          ]} />
          {price === null ? <p>There is no {late ? '' : 'current '}price for {stock.symbol}, so the number of shares can’t be worked out.</p>
            : shares === 0 ? <p>One share costs {fmtRupees(price)}, more than that. Even a single share would be a bigger bet than you planned.</p> : null}
          {cost > PAPER_CASH ? <p>Practice starts with {fmtRupees(PAPER_CASH, 0)}, so practise with fewer shares.</p> : null}
        </>
      )}
      <ButtonLink href={practiceHref(stock.symbol, shares > 0 ? shares : null)} iconEnd="arrow-right">Practise buying it</ButtonLink>
      <p className="nx-note">Virtual money, real prices{late ? onDay(late).replace(' on', ' from') : ''} and charges.</p>
      <ProfileSheet open={asking} onClose={() => setAsking(false)} />
    </Card>
  );
}
