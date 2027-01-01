'use client';
// The funds behind one part of a plan: which pass the checks, why, and what would remove them.
// The checks are in lib/funds.ts; nothing here ranks or filters on its own.
import { useEffect, useState } from 'react';
import { loadFunds } from '@/lib/fundLoader';
import { dropOut, FUND_QUERIES, nextInLine, overMinimum, picksFor, rule, type Fund as FundData, type Pick } from '@/lib/funds';
import { choose, type Mode } from '@/lib/invest';
import { etfHref } from '@/lib/links';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { Link } from '../../ui/Link';
import { FundRow } from '../../ui/Rows';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { kindName, rupees } from './parts';

export interface FundPart { kind: string; why: string; amount?: number; merged?: string[] }

/** Money that the parts share, when how it divides between them is up to the reader: a fund that asks for more than all of it is left out. */
export interface Shared { amount: number; mode: Mode }

export function FundSheet({ open, onClose, title, parts, mode, shared }: {
  open: boolean; onClose: () => void; title: string; parts: FundPart[];
  /** With a mode each part shows one fund that takes its amount, and the rest to compare; without, up to three. */
  mode?: Mode; shared?: Shared;
}) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title={title}><Body parts={parts} mode={mode} shared={shared} /></Dialog>;
}

/** What to know about a fund's minimum before putting `amount` in it; null when it takes that much. AMFI's list has the
 *  minimum for a one-time purchase only, so a monthly amount below it may still be fine. */
export function minimumNote(fund: FundData, amount: number, mode: Mode): string | null {
  if (fund.min_investment === null) return 'We don’t have its minimum. Check it with the fund house first.';
  const min = overMinimum(fund, amount);
  if (min === null) return null;
  return mode === 'monthly' ? `Needs ${rupees(min)} or more as a one-time purchase. A SIP can often start lower: check with the fund house.`
    : `Needs ${rupees(min)} or more to start. This part can wait and be added with your next amount.`;
}

/** The funds that pass for each kind and take its amount, ready to choose from; `dearer` counts those that pass but ask for
 *  more. undefined while loading; a kind is null when its funds didn't load. */
export function usePicks(parts: { kind: string; amount?: number }[]): { picks: Record<string, Pick[] | null> | undefined; dearer: Record<string, number>; failed: boolean; retry: () => void } {
  const key = parts.map(p => p.kind).join('|');
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Record<string, FundData[] | null> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    Promise.all(key.split('|').map(async kind => {
      const q = FUND_QUERIES[kind];
      return [kind, q ? await loadFunds(q) : null] as const;
    })).then(all => { if (alive) setLoaded(Object.fromEntries(all)); });
    return () => { alive = false; };
  }, [key, attempt]);
  const retry = () => { setLoaded(undefined); setAttempt(a => a + 1); };
  const found = parts.filter(p => loaded?.[p.kind]).map(p => [p.kind, picksFor(loaded![p.kind]!, FUND_QUERIES[p.kind], p.amount)] as const);
  return {
    picks: loaded && { ...Object.fromEntries(Object.keys(loaded).filter(k => !loaded[k]).map(k => [k, null])), ...Object.fromEntries(found.map(([k, f]) => [k, f.picks])) },
    dearer: Object.fromEntries(found.map(([k, f]) => [k, f.dearer])),
    failed: loaded !== undefined && Object.values(loaded).some(f => f === null), retry,
  };
}

function Body({ parts, mode, shared }: { parts: FundPart[]; mode?: Mode; shared?: Shared }) {
  const { picks, dearer, failed, retry } = usePicks(parts.map(p => ({ kind: p.kind, amount: p.amount ?? shared?.amount })));
  return (
    <div className="nx-stack pl-sheet">
      <p className="nx-note">Funds that pass the checks. Same checks for everyone. Not a recommendation.</p>
      {failed ? <ErrorState title="We couldn’t load the funds" onRetry={retry}>Your plan doesn’t depend on them, and anything you saved is safe. Check your connection and try again.</ErrorState> : null}
      {parts.map(p => (
        <section key={p.kind} className="pl-kind">
          <div className="nx-row nx-row-between"><h3>{kindName(p.kind)}</h3>{p.amount ? <strong className="nx-num">{rupees(p.amount)}{mode === 'monthly' ? ' a month' : ''}</strong> : null}</div>
          <p>{p.why}</p>
          {p.merged?.length ? <p className="nx-note">Includes your share for {p.merged.map(kindName).join(', ')}: too little for a fund of its own.</p> : null}
          {picks === undefined ? <SkeletonRows rows={mode ? 1 : 3} what={kindName(p.kind)} /> : picks[p.kind] ? <Funds kind={p.kind} picks={picks[p.kind]!} dearer={dearer[p.kind]} amount={p.amount} mode={mode} shared={shared} /> : null}
          {p.kind === 'Index Fund (NIFTY 50)' ? <p className="nx-note">Have a demat account? An ETF can copy the same index. You buy whole units at the market’s price, which can differ from what they hold, your broker may charge for it, and not every broker can buy them for you each month. <Link className="nx-text-link" href={`${etfHref()}?kind=broad&q=Nifty+50`}>What ETFs are, and how far each is from its value</Link></p> : null}
        </section>
      ))}
      <Disclosure summary="How we choose">
        <ul className="pl-bullets">
          {parts.map(p => FUND_QUERIES[p.kind] ? <li key={p.kind}><strong>{kindName(p.kind)}.</strong> {rule(FUND_QUERIES[p.kind], picks?.[p.kind]?.[0]?.byCost)}</li> : null)}
        </ul>
        <p>Only direct plans are listed. Past returns don’t promise future ones.</p>
        <p>We don’t know how large a fund is, or whether it has stopped taking new money or large one-time amounts for now. Its own website says so: look before you pay.</p>
      </Disclosure>
    </div>
  );
}

function Funds({ kind, picks, dearer, amount = 0, mode, shared }: { kind: string; picks: Pick[]; dearer: number; amount?: number; mode?: Mode; shared?: Shared }) {
  const q = FUND_QUERIES[kind];
  const chosen = choose(picks, amount);
  if (!chosen) return <p className="nx-note">No fund of this kind passes the checks today. This part can wait until one does.</p>;
  const { next, byCost } = picks[0];
  const line = next ? <p className="nx-note">{nextInLine(next, q, byCost)}</p> : null;
  const money = mode ? { amount, mode } : shared;
  const more = money && dearer > 0 ? <p className="nx-note">{dearer} more {dearer === 1 ? 'fund passes the checks but asks' : 'funds pass the checks but ask'} for more than {rupees(money.amount)} to start{money.mode === 'monthly' ? ' with a one-time purchase. A SIP in one can often start lower: check with the fund house' : ''}.</p> : null;
  if (!mode) return <>{picks.map(p => <Fund key={p.fund.code} pick={p} kind={kind} money={money} />)}{more}{line}</>;
  const others = picks.filter(p => p !== chosen.pick);
  return (
    <>
      <Fund pick={chosen.pick} kind={kind} money={money} />
      {more}
      {others.length ? <Disclosure summary={`Compare with ${others.length === 1 ? 'another that passes' : `${others.length} others that pass`}`}>{others.map(p => <Fund key={p.fund.code} pick={p} kind={kind} money={money} />)}{line}</Disclosure> : null}
    </>
  );
}

function Fund({ pick: p, kind, money }: { pick: Pick; kind: string; money?: Shared }) {
  const note = money ? minimumNote(p.fund, money.amount, money.mode) : null;
  return (
    <div className="pl-fund">
      <ul><FundRow fund={p.fund} /></ul>
      <p>Passes because: {p.reason}.{p.fund.min_investment == null ? '' : ` Minimum first investment ${rupees(p.fund.min_investment)}.`}</p>
      <p><strong>What could go wrong:</strong> {FUND_QUERIES[kind].wrong}</p>
      {note ? <p className="pl-heed">{note}</p> : null}
      <Disclosure summary="What would remove it"><p>{dropOut(p, FUND_QUERIES[kind])}</p></Disclosure>
    </div>
  );
}
