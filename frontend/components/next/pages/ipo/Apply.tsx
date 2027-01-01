// How applying works, step by step, with this IPO's own amounts and dates. It says what happens, never whether to.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { fmtRupees } from '@/lib/api';
import { lotShares, shortDay, timetable, type IpoEntry } from '@/lib/ipo';
import { holiday } from '@/lib/market';
import { rulesOn, TEXT_DAY } from '@/lib/rules';
import { pct, time } from '@/lib/rulesWords';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';

const shut = (date: string) => holiday(new Date(`${date}T06:00:00Z`)) !== null;
const GMP_ADVICE = 'https://www.sebi.gov.in/media-and-notifications/press-releases/nov-2026/advisory-regarding-unregulated-pre-listing-premium-often-called-as-grey-market-premium-gmp-for-upcoming-initial-public-offers-ipos-_105942.html';

const TAX = rulesOn(TEXT_DAY);

export function Apply({ entry: e }: { entry: IpoEntry }) {
  const closes = e.ipo?.closes ?? e.issue?.closes ?? null;
  const t = closes ? timetable(closes, shut) : null;
  const price = e.ipo?.price_high ?? e.ipo?.price_low ?? null;
  const lot = e.sme ? null : lotShares(price);
  const steps: { title: string; text: ReactNode }[] = [
    e.sme
      ? { title: 'You need more than ₹2 lakh', text: 'That is the least an SME application can be, so ₹15,000 won’t do. SEBI agreed in December 2026 to lower it to ₹1 lakh, but that isn’t in force yet.' }
      : { title: 'The smallest application is ₹10,000 to ₹15,000', text: lot && price ? `Shares are sold in fixed lots. At ${fmtRupees(price)} a share, one lot is between ${lot[0].toLocaleString('en-IN')} and ${lot[1].toLocaleString('en-IN')} shares. Your broker’s app shows the exact number. All of that money would be in one company.` : 'That buys one lot, a fixed number of shares. Your broker’s app shows how many. All of that money would be in one company.' },
    ...(e.sme ? [] : [{ title: 'You choose a price, or the “cut-off”', text: 'Cut-off means you accept whatever final price is set inside the range. If you name a lower price and the final one is higher, you get nothing.' }]),
    { title: `Approve the UPI request by 5 pm${closes ? ` on ${shortDay(closes)}` : ' on closing day'}`, text: 'Apply in your broker’s app by 4 pm that day. Then a request comes to your UPI app. Without your approval, the application doesn’t count. The money is blocked, not taken: it stays in your account, but you can’t spend it. You can cancel until the issue closes.' },
    { title: `A draw decides${t ? `, about ${shortDay(t.allotted)}` : ', the next working day'}`, text: e.sme ? 'If more people apply than there are shares, a draw decides who gets any.' : 'If more small investors apply than there are lots, a computer draws who gets one lot. Applying early or asking for more doesn’t help.' },
    { title: `Shares or money back${t ? ` by ${shortDay(t.freed)}` : ' the day after that'}`, text: 'If you got shares, they appear in your demat account and the money is taken. If not, the whole amount is free again.' },
    { title: `Trading starts${t ? ` about ${shortDay(t.trades)}` : ', three working days after closing'}`, text: <>The first price can be above or below what you paid. A gain on shares sold within {time(TAX.months.equity)} is taxed at {pct(TAX.short)}. If you got none, you can still buy them on the exchange that day or any later one.</> },
  ];
  return (
    <Card>
      <SectionHeader level={3} title="How applying works" sub={t ? 'The days after closing follow SEBI’s timetable. The company can announce others.' : undefined} />
      <ol className="ip-steps">{steps.map(s => <li key={s.title}><h4>{s.title}</h4><p>{s.text}</p></li>)}</ol>
      <p className="ip-gap nx-alone"><Link className="nx-text-link" href="/ipo#past">What happened to past IPOs</Link></p>
      <Gmp />
    </Card>
  );
}

/** What the premium is, and why it isn't on this site. */
export function Gmp() {
  return (
    <Disclosure summary="What is the “GMP” people quote, and why isn’t it here?">
      <p className="nx-prose">The grey market premium is how much above the issue price some people say they’d pay before the shares list, in private deals off the exchange. Nobody checks the figure, and a deal at that price has no protection if the other side doesn’t pay. In November 2026 SEBI told investors not to take it as a sign of the listing price, and told brokers and others it regulates to stop publishing it. So we don’t show it. <a className="nx-text-link" href={GMP_ADVICE} target="_blank" rel="noopener noreferrer">Read SEBI’s advice<span className="nx-sr"> (opens SEBI’s site)</span></a></p>
    </Disclosure>
  );
}
