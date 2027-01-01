'use client';
// The last part of a comparison. It needs the sums that divide somebody's money, so it comes with the figures and not with the page (ComparePage.tsx).
import { useState } from 'react';
import { fmtRupees } from '@/lib/api';
import { practiceHref, sharesFor } from '@/lib/links';
import { buysLine } from '@/lib/matches';
import { lateDay, onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { useProfile } from '@/lib/profileStore';
import { shareWords } from '@/lib/shareMoney';
import { useShareMoney } from '@/lib/shareMoneyStore';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { laterSheet } from '../../ui/later';
import type { Company } from './useCompare';

const ProfileSheet = laterSheet(() => import('../profile/ProfileSheet').then(m => m.ProfileSheet));

/** What the amount the profile sets for one stock buys of each. */
export function WithYourMoney({ companies }: { companies: Company[] }) {
  const { profile } = useProfile();
  const money = useShareMoney(), each = money?.perStock || null;
  const late = useLate();
  const [asking, setAsking] = useState(false);
  const ask = (words: string) => <button type="button" className="nx-text-link" aria-haspopup="dialog" onClick={() => setAsking(true)}>{words}</button>;
  return (
    <Card aria-labelledby="cmp-money">
      <SectionHeader id="cmp-money" title="With your money" sub={profile && each !== null
        ? <>Of your {fmtRupees(money!.of, 0)}{money!.monthly ? ' a month' : ''}, a plan puts about {fmtRupees(each, 0)} in one company. {ask('Change')}</>
        : profile && money ? <>{shareWords(money, profile.horizon)} {ask('Change')}</>
        : <>{ask('Say how much you have to invest')} and this shows how many shares of each your amount buys.</>} />
      <ul className="cmp-money">
        {companies.map((c, i) => {
          const { symbol, price } = c.detail.stock;
          const shares = each !== null ? sharesFor(each, price) : 0;
          const buys = each !== null ? buysLine(shares, price, each, late?.day && lateDay(late.day)) : price === null ? { main: late ? 'No price' : 'No price today', sub: '' } : { main: `One share ${late ? 'cost' : 'costs'} ${fmtRupees(price)}${late ? onDay(late) : ''}`, sub: '' };
          return (
            <li key={symbol} data-n={i + 1}>
              <p className="cmp-tag">{c.side.name}</p>
              <p><strong className="nx-num">{buys.main}</strong>{buys.sub ? <small>{buys.sub}</small> : null}</p>
              {price === null ? null : <ButtonLink size="sm" href={practiceHref(symbol, shares > 0 ? shares : null)} aria-label={`Practise with ${shares > 0 ? `${shares} shares of ` : ''}${c.side.name}`}>{shares > 0 ? `Practise with ${shares.toLocaleString('en-IN')} share${shares === 1 ? '' : 's'}` : 'Practise buying'}</ButtonLink>}
            </li>
          );
        })}
      </ul>
      <p className="nx-note">Virtual money, real prices{late ? onDay(late).replace(' on', ' from') : ''} and charges. A lower share price doesn’t make a company cheaper.</p>
      <ProfileSheet open={asking} onClose={() => setAsking(false)} />
    </Card>
  );
}
