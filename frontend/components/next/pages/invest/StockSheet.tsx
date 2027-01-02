'use client';
// The part of a plan for shares someone picks themselves: companies that pass their profile's checks, with
// whole shares sized to the amount. The checks are in lib/profile.ts, the sums in lib/invest.ts.
import Link from 'next/link';
import { practiceHref } from '@/lib/links';
import { apportion, basket } from '@/lib/invest';
import { charges } from '@/lib/paperBook';
import { todayInIndia } from '@/lib/rules';
import { badTimes, lookCloser } from '@/lib/matches';
import { asShown, dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { LENDERS } from '@/lib/profileBook';
import { RULES } from '@/lib/profileRules';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { List, StockRow } from '../../ui/Rows';
import { Facts } from '../../ui/Stat';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { rupees } from '../plan/basics';
import { LIST_RULES, PassedOver } from '../premium/PassedOver';
import { LeftOut } from '../stock/ExtraWatch';
import { usePlanStocks, type PlanStocks } from './usePlanStocks';

export function StockSheet({ open, onClose, onFund, ...rest }: { open: boolean; onClose: () => void; /** Moves this part to the index fund; absent where the plan can’t be changed. */ onFund?: () => void } & PlanStocks) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title="Shares you pick yourself" foot={onFund && <><Button onClick={onFund}>Put this in the index fund</Button><Button variant="primary" onClick={onClose}>Back to my plan</Button></>}><Body {...rest} /></Dialog>;
}

const fee = (value: number) => charges('BUY', value, todayInIndia()).total;

function Body({ amount, mode, risk, years, sectors }: PlanStocks) {
  const late = useLate(), today = dated(late, 'today', d => `at the prices of ${d}`, 'now');
  const { rhythm, holdings, perStock, matches, over, leftOut, loading, failed, partial, retry } = usePlanStocks({ amount, mode, risk, years, sectors });
  const buys = matches.map(m => ({ price: m.stock.price ?? 0, shares: m.shares }));
  // Once: everything is bought together. Monthly: one company at a time, each with its own budget.
  const together = basket(buys, amount, fee);
  const shares = rhythm ? buys.map(b => basket([b], perStock, fee).shares[0]) : together.shares;
  const [cost, fees, left] = apportion([together.cost, together.fees, together.left], amount);

  return (
    <div className="nx-stack pl-sheet">
      <p>This part is for learning to pick companies. An index fund holds 50 at once and asks nothing of you: if you’d rather have that, put this part there too. Nobody knows which companies will do better, and our checks don’t either.</p>
      <p className="nx-prose">
        {rhythm
          ? <>Set <strong>{rupees(amount)}</strong> a month aside. {rhythm.every === 1 ? 'Every month' : `Every ${rhythm.every} months`}, put about <strong>{rupees(rhythm.perBuy)}</strong> into the next company on a list like this, until you hold {holdings}. Smaller buys lose too much to charges.</>
          : <>About <strong>{rupees(perStock)}</strong> in each of {holdings} companies, so no single one can sink the plan. Whole shares only.</>}
      </p>
      {loading ? <SkeletonRows rows={Math.min(5, holdings)} what="companies that pass the checks" />
        : failed ? <ErrorState title="We couldn’t load the companies" onRetry={retry}>Your plan doesn’t depend on them. Check your connection and try again.</ErrorState>
        : !matches.length ? <><EmptyState icon="funnel" title={over.dear.length || over.owned.length ? 'None of those that pass fits this money' : `Nothing passes every check ${today}`}>Leave this part in the index fund.</EmptyState><PassedOver {...over} perStock={perStock} /></>
        : (
          <>
            <section>
              <h3>Companies that pass the checks</h3>
              <p className="nx-note">Same checks for everyone with your answers. Not a recommendation.{sectors.length ? ' Only the sectors in your profile.' : ''}</p>
              <div className="pl-stocks">
                <List>
                  {matches.map(({ stock: s, reasons, removal }, i) => (
                    <StockRow key={s.symbol} stock={s}
                      sub={shares[i] > 0 ? `${shares[i]} share${shares[i] === 1 ? '' : 's'}, ${rupees(shares[i] * (s.price ?? 0))}` : `One share costs more than ${rupees(perStock)}`}
                      note={<>
                        Passes with a score of {s.score} of 100{reasons.length ? `. ${reasons.join(', ')}` : ''}.
                        {lookCloser(s, !!s.sector && LENDERS.has(s.sector), perStock).map(t => <strong key={t}> Look closer: {t[0].toLowerCase() + t.slice(1)}.</strong>)}
                        {' '}What could go wrong: {badTimes(s)[0].toLowerCase() + badTimes(s).slice(1)}.
                        {removal[0] ? ` It would leave if ${asShown(late, removal[0].rule)}.` : ''}{' '}
                        <Link className="nx-text-link" href={practiceHref(s.symbol, shares[i] > 0 ? shares[i] : null)}>Practise this buy<span className="nx-sr"> of {s.name ?? s.symbol}</span></Link>
                      </>} />
                  ))}
                </List>
              </div>
            </section>
            <PassedOver {...over} perStock={perStock} />
            <LeftOut asOf={leftOut.asOf} stocks={leftOut.stocks} />
            {partial ? <p className="pl-heed">Part of the list didn’t load, so some companies may be missing.</p> : null}
            {rhythm ? <p className="nx-note">Each buy is sized to {rupees(perStock)}, with charges.{matches.length < holdings ? ` Only ${matches.length} of ${holdings} companies pass ${today}: put the rest in the index fund.` : ''}</p> : (
              <section>
                <h3>Where the {rupees(amount)} goes</h3>
                <Facts items={[
                  { label: 'Shares', value: rupees(cost) },
                  { label: 'Tax and exchange charges, with a broker that charges nothing itself', value: rupees(fees) },
                  { label: matches.length < holdings ? `Left over: only ${matches.length} of ${holdings} companies pass ${today}` : 'Left over, as only whole shares can be bought', value: rupees(left) },
                  { label: <strong>In all</strong>, value: rupees(cost + fees + left) },
                ]} />
                <p className="nx-note">Add what is left over to the index fund.</p>
              </section>
            )}
          </>
        )}
      <Disclosure summary="How we choose">
        <p>{RULES[risk].desc} {LIST_RULES}</p>
        <p>Buying shares needs a demat and trading account. Read a company’s page and practise with virtual money first.</p>
      </Disclosure>
    </div>
  );
}
