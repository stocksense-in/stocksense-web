'use client';
// What happened to every IPO on NSE since 2016: the first day, then six months, a year and three years on, with the losers first.
import Link from 'next/link';
import { useState } from 'react';
import type { IpoBoardRecord, IpoRecord } from '@/lib/api';
import { fmtRupees } from '@/lib/api';
import { shortDay } from '@/lib/ipo';
import { bandRows, became, count, headline, inHundred, outcomeOf, skewed, WHEN, type Buyer, type When } from '@/lib/ipoRecord';
import { tipHref } from '@/lib/tipCheck';
import { BarList } from '../../ui/BarList';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Change } from '../../ui/Price';
import { Facts } from '../../ui/Stat';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../../ui/State';
import { Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { Gmp } from './Apply';

type BoardId = 'mainboard' | 'sme';
const BOARD: Record<BoardId, { label: string; amount: number }> = { mainboard: { label: 'Main board', amount: 15_000 }, sme: { label: 'SME', amount: 200_000 } };
const BUYERS: { id: Buyer; label: string }[] = [{ id: 'allotted', label: 'Got shares in the IPO' }, { id: 'bought', label: 'Bought after day one' }];
const over40 = (b: IpoBoardRecord) => b.day_one.bands.slice(-2).reduce((a, c) => a + c, 0);

/** For someone who was told "40% listing gain, sure": the count, before anything else on the page. Nothing when it didn't load. */
export function SureGain({ record }: { record: IpoRecord | null | undefined }) {
  if (record === undefined) return <Card tone="brass" className="ip-sure"><h2>Been told an IPO is a sure gain?</h2><Loading what="what happened to past IPOs"><Skeleton /><Skeleton w="80%" /><Skeleton w={220} h={44} /></Loading></Card>;
  const b = record?.boards.mainboard;
  if (!b) return null;
  const { n, below } = b.day_one, up = over40(b);
  return (
    <Card tone="brass" className="ip-sure">
      <h2>Been told an IPO is a sure gain?</h2>
      <p className="nx-prose">Of {count(n)} main board IPOs on NSE since {b.first.slice(0, 4)}, <strong>{count(below)} ended the first day below the issue price</strong>. That’s {inHundred(below, n)}. {count(up)} ended it 40% or more above, or {inHundred(up, n)}. In a popular one, a draw decides whether you get any shares at all.</p>
      <div className="nx-row nx-wrap ip-gap"><ButtonLink href="#past" size="sm">See what happened to them</ButtonLink><ButtonLink href={tipHref()} size="sm" variant="quiet">Check a tip someone sent you</ButtonLink></div>
      <Gmp />
    </Card>
  );
}

export function PastIpos({ record, retry }: { record: IpoRecord | null | undefined; retry: () => void }) {
  return (
    <Card id="past" className="ip-past">
      <SectionHeader title="What happened to past IPOs" sub="Every IPO that listed on NSE since 2016, including companies that have left since." />
      {record === undefined ? <SkeletonRows rows={6} what="what happened to past IPOs" />
        : record === null ? <ErrorState title="We couldn’t load what happened to past IPOs" onRetry={retry}>Check your connection and try again.</ErrorState>
        : !record.boards.mainboard && !record.boards.sme ? <EmptyState icon="clock" title="This hasn’t been worked out yet" />
        : <Body record={record} />}
    </Card>
  );
}

function Body({ record }: { record: IpoRecord }) {
  const [on, setOn] = useState<BoardId>('mainboard');
  const [when, setWhen] = useState<When>('day');
  const [buyer, setBuyer] = useState<Buyer>('allotted');
  const b = record.boards[on];
  const o = b ? outcomeOf(b, when, buyer) : null;
  const { amount } = BOARD[on];
  const money = (r: number) => fmtRupees(became(amount, r), 0);
  const index = record.index.replace('NIFTY', 'Nifty');
  const left = Object.values(record.left_out).reduce((a, c) => a + c, 0);
  return (
    <>
      <div className="ip-picks">
        <Segmented label="Which board" value={on} onChange={setOn} options={(Object.keys(BOARD) as BoardId[]).map(id => ({ id, label: BOARD[id].label }))} />
        <Segmented label="How long after" value={when} onChange={setWhen} options={WHEN} />
        {when === 'day' ? null : <Segmented label="How the shares were bought" value={buyer} onChange={setBuyer} options={BUYERS} />}
      </div>
      {!b || !o ? <p className="nx-prose">Too few are old enough to say.</p> : (
        <>
          <p className="ip-head" aria-live="polite">{headline(b, when, buyer, index)}</p>
          <div className="ip-result">
            <div>
              <h3>What {fmtRupees(amount, 0)} became</h3>
              <Facts items={[
                { label: 'Worst tenth of IPOs', value: `${money(o.spread.p10)} or less` },
                { label: 'The middle one', value: money(o.spread.p50) },
                { label: 'Best tenth', value: `${money(o.spread.p90)} or more` },
                ...(o.against ? [{ label: `${index} over the same dates, the middle one`, value: money(o.against.index_p50) }] : []),
              ]} />
              <p className="nx-note ip-gap">{when === 'day' ? 'At the first day’s close, for someone who got shares at the issue price.' : buyer === 'bought' ? 'For someone who bought at the first day’s close.' : 'For someone who got shares at the issue price.'}{on === 'sme' ? ' About ₹2 lakh is the least you can apply with here.' : ''}</p>
              {o.spread.n < b.issues ? <p className="nx-note">The other {count(b.issues - o.spread.n)} listed too recently to count here.</p> : null}
              {skewed(o.spread) ? <p className="nx-note">The average is {money(o.spread.mean)}. A few big winners pull it above what most people got.</p> : null}
            </div>
            <div>
              <h3>Every one of the {count(o.spread.n)}, by result</h3>
              <BarList max={Math.max(...o.spread.bands)} items={bandRows(o.spread.bands, record.bands).map(r => ({ label: r.label, value: r.n, shown: count(r.n) }))} />
            </div>
          </div>
          <Disclosure summary="The first day, year by year">
            <p className="nx-prose">Good years and poor ones come in runs. A run says nothing about the next IPO. Years with fewer than 10 IPOs aren’t shown.</p>
            <Table caption="First-day results by year" rows={[...b.years].reverse()} rowKey={y => String(y.year)} phone="scroll" columns={[
              { key: 'year', label: 'Year', cell: y => y.year },
              { key: 'n', label: 'IPOs', num: true, cell: y => count(y.n) },
              { key: 'below', label: 'Ended below', num: true, cell: y => count(y.below) },
              { key: 'up', label: '40% or more up', num: true, cell: y => count(y.over40) },
              { key: 'mid', label: 'Middle one', num: true, cell: y => <Change pct={y.p50 * 100} digits={1} /> },
            ]} />
          </Disclosure>
        </>
      )}
      {b ? (
        <ul className="ip-limits nx-note">
          <li>Companies that later left the exchange are counted. {b.gone ? `${count(b.gone)} of these ${count(b.issues)} no longer trade: they stay at their last price, so the real result may be worse.` : `All ${count(b.issues)} still trade.`}</li>
          <li>The more people want an issue, the fewer applicants get shares. We hold no record of how many did, so these figures can’t include those who got none.</li>
          <li>Prices only, without dividends, brokerage or tax. IPOs only on BSE aren’t here, and {count(left)} from NSE’s list are left out because they weren’t new listings or hadn’t traded there first.</li>
          {record.as_of ? <li>Up to {shortDay(record.as_of)} {record.as_of.slice(0, 4)}. The past doesn’t say what the next one will do. <Link className="nx-text-link" href="/how-it-works">How we work things out</Link></li> : null}
        </ul>
      ) : null}
    </>
  );
}
