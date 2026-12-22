'use client';
// The part of a plan for shares someone picks themselves: companies that pass their profile's checks, with
// whole shares sized to the amount. The checks are in lib/profile.ts, the sums in lib/invest.ts.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, type StockOut } from '@/lib/api';
import { practiceHref } from '@/lib/checklist';
import { apportion, basket, horizonFor, stockRhythm, type Mode } from '@/lib/invest';
import { charges } from '@/lib/paper';
import { lookCloser } from '@/lib/matches';
import { LENDERS, pick, queries, RULES, sizing, type Profile, type Risk } from '@/lib/profile';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { List, StockRow } from '../../ui/Rows';
import { Facts } from '../../ui/Stat';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { rupees, StillLoading } from '../plan/parts';

interface Props { amount: number; mode: Mode; risk: Risk; years: number; sectors: string[] }

export function StockSheet({ open, onClose, ...rest }: { open: boolean; onClose: () => void } & Props) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title="Shares you pick yourself"><Body {...rest} /></Dialog>;
}

const fee = (value: number) => charges('BUY', value).total;

function Body({ amount, mode, risk, years, sectors }: Props) {
  const rhythm = mode === 'monthly' ? stockRhythm(amount) : null;
  const capital = rhythm ? rhythm.perBuy * RULES[risk].holdings : amount;
  const sectorKey = sectors.join(',');
  const p: Profile = useMemo(
    () => ({ version: 1, capital, horizon: horizonFor(years), risk, sectors: sectorKey ? sectorKey.split(',') : [] }),
    [capital, years, risk, sectorKey],
  );
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<{ results: StockOut[]; missing: number; asked: number } | undefined>(undefined);
  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(queries(p).map(q => api.screen(q, ctl.signal))).then(pages => {
      if (!ctl.signal.aborted) setRows({ results: pages.flatMap(pg => pg?.results ?? []), missing: pages.filter(pg => pg === null).length, asked: pages.length });
    });
    return () => ctl.abort();
  }, [p, attempt]);
  const retry = () => { setRows(undefined); setAttempt(a => a + 1); };

  const { holdings, perStock } = sizing(p);
  const matches = rows ? pick(rows.results, p, holdings) : [];
  const buys = matches.map(m => ({ price: m.stock.price ?? 0, shares: m.shares }));
  // Once: everything is bought together. Monthly: one company at a time, each with its own budget.
  const together = basket(buys, amount, fee);
  const shares = rhythm ? buys.map(b => basket([b], perStock, fee).shares[0]) : together.shares;
  const [cost, fees, left] = apportion([together.cost, together.fees, together.left], amount);

  return (
    <div className="nx-stack pl-sheet">
      <p>You can leave this in the index fund instead. It is here for when you want to learn to pick companies.</p>
      <p className="nx-prose">
        {rhythm
          ? <>Set <strong>{rupees(amount)}</strong> a month aside. {rhythm.every === 1 ? 'Every month' : `Every ${rhythm.every} months`}, put about <strong>{rupees(rhythm.perBuy)}</strong> into the next company on a list like this, until you hold {holdings}. Smaller buys lose too much to charges.</>
          : <>About <strong>{rupees(perStock)}</strong> in each of {holdings} companies, so no single one can sink the plan. Whole shares only.</>}
      </p>
      {rows === undefined ? <><SkeletonRows rows={Math.min(5, holdings)} what="companies that pass the checks" /><StillLoading /></>
        : rows.missing === rows.asked ? <ErrorState title="We couldn’t load the companies" onRetry={retry}>Your plan doesn’t depend on them. Check your connection and try again.</ErrorState>
        : !matches.length ? <EmptyState icon="funnel" title="Nothing passes every check today">Leave this part in the index fund.</EmptyState>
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
                        {lookCloser(s, !!s.sector && LENDERS.has(s.sector)).map(t => <strong key={t}> Look closer: {t[0].toLowerCase() + t.slice(1)}.</strong>)}
                        {removal[0] ? ` It would leave if ${removal[0].rule}.` : ''}{' '}
                        <Link className="nx-text-link" href={practiceHref(s.symbol, shares[i] > 0 ? shares[i] : null)}>Practise this buy<span className="nx-sr"> of {s.name ?? s.symbol}</span></Link>
                      </>} />
                  ))}
                </List>
              </div>
            </section>
            {rows.missing ? <p className="pl-heed">Part of the list didn’t load, so some companies may be missing.</p> : null}
            {rhythm ? <p className="nx-note">Each buy is sized to {rupees(perStock)}, with charges.</p> : (
              <section>
                <h3>Where the {rupees(amount)} goes</h3>
                <Facts items={[
                  { label: 'Shares', value: rupees(cost) },
                  { label: 'Tax and exchange charges, with a broker that charges nothing itself', value: rupees(fees) },
                  { label: matches.length < holdings ? `Left over: only ${matches.length} of ${holdings} companies pass today` : 'Left over, as only whole shares can be bought', value: rupees(left) },
                  { label: <strong>In all</strong>, value: rupees(cost + fees + left) },
                ]} />
                <p className="nx-note">Add what is left over to the index fund.</p>
              </section>
            )}
          </>
        )}
      <Disclosure summary="How we choose">
        <p>{RULES[risk].desc} The list takes turns across sectors, so one can’t fill it.</p>
        <p>Buying shares needs a demat and trading account. Read a company’s page and practise with virtual money first.</p>
      </Disclosure>
    </div>
  );
}
