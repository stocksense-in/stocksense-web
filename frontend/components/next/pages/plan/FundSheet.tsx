'use client';
// The funds behind one part of a plan: which pass the checks, why, and what would remove them.
// The checks are in lib/funds.ts; nothing here ranks or filters on its own.
import { useEffect, useState } from 'react';
import { loadFunds } from '@/lib/fundLoader';
import { dropOut, FUND_QUERIES, nextInLine, pickFunds, rule, type Pick } from '@/lib/funds';
import { choose, type Mode } from '@/lib/invest';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { FundRow } from '../../ui/Rows';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { kindName, rupees, StillLoading } from './parts';

export interface FundPart { kind: string; why: string; amount?: number; merged?: string[] }

/** The shared wording, without words that would rank a fund or claim a cost we don't know. */
const plain = (text: string) => text.replace('among the best of', 'among the highest of').replaceAll('the best', 'the highest').replace('at the lowest cost', 'at a low cost');

export function FundSheet({ open, onClose, title, parts, mode }: {
  open: boolean; onClose: () => void; title: string; parts: FundPart[];
  /** With a mode each part shows one fund that fits its amount, and the rest to compare; without, up to three. */
  mode?: Mode;
}) {
  return <Dialog kind="sheet" open={open} onClose={onClose} title={title}><Body parts={parts} mode={mode} /></Dialog>;
}

/** The funds that pass for each kind, ready to choose from. undefined while loading; a kind is null when its funds didn't load. */
export function usePicks(kinds: string[]): { picks: Record<string, Pick[] | null> | undefined; failed: boolean; retry: () => void } {
  const key = kinds.join('|');
  const [attempt, setAttempt] = useState(0);
  const [picks, setPicks] = useState<Record<string, Pick[] | null> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    Promise.all(key.split('|').map(async kind => {
      const q = FUND_QUERIES[kind];
      const funds = q ? await loadFunds(q) : null;
      return [kind, funds && pickFunds(funds, q)] as const;
    })).then(all => { if (alive) setPicks(Object.fromEntries(all)); });
    return () => { alive = false; };
  }, [key, attempt]);
  const retry = () => { setPicks(undefined); setAttempt(a => a + 1); };
  return { picks, failed: picks !== undefined && Object.values(picks).some(p => p === null), retry };
}

function Body({ parts, mode }: { parts: FundPart[]; mode?: Mode }) {
  const { picks, failed, retry } = usePicks(parts.map(p => p.kind));
  return (
    <div className="nx-stack pl-sheet">
      <p className="nx-note">Funds that pass the checks. Same checks for everyone. Not a recommendation.</p>
      {failed ? <ErrorState title="We couldn’t load the funds" onRetry={retry}>Your plan doesn’t depend on them, and anything you saved is safe. Check your connection and try again.</ErrorState> : null}
      {parts.map(p => (
        <section key={p.kind} className="pl-kind">
          <div className="nx-row nx-row-between"><h3>{kindName(p.kind)}</h3>{p.amount ? <strong className="nx-num">{rupees(p.amount)}{mode === 'monthly' ? ' a month' : ''}</strong> : null}</div>
          <p>{plain(p.why)}</p>
          {p.merged?.length ? <p className="nx-note">Includes your share for {p.merged.map(kindName).join(', ')}: too little for a fund of its own.</p> : null}
          {picks === undefined ? <><SkeletonRows rows={mode ? 1 : 3} what={kindName(p.kind)} /><StillLoading /></> : picks[p.kind] ? <Funds kind={p.kind} picks={picks[p.kind]!} amount={p.amount} mode={mode} /> : null}
        </section>
      ))}
      <Disclosure summary="How we choose">
        <ul className="pl-bullets">
          {parts.map(p => FUND_QUERIES[p.kind] ? <li key={p.kind}><strong>{kindName(p.kind)}.</strong> {plain(rule(FUND_QUERIES[p.kind], picks?.[p.kind]?.[0]?.byCost))}</li> : null)}
        </ul>
        <p>Only direct plans are listed. Past returns don’t promise future ones.</p>
      </Disclosure>
    </div>
  );
}

function Funds({ kind, picks, amount = 0, mode }: { kind: string; picks: Pick[]; amount?: number; mode?: Mode }) {
  const q = FUND_QUERIES[kind];
  const chosen = choose(picks, amount);
  if (!chosen) return <p className="nx-note">No fund of this kind passes the checks today. This part can wait until one does.</p>;
  const { next, byCost } = picks[0];
  const line = next ? <p className="nx-note">{nextInLine(next, q, byCost)}</p> : null;
  if (!mode) return <>{picks.map(p => <Fund key={p.fund.code} pick={p} kind={kind} />)}{line}</>;
  const others = picks.filter(p => p !== chosen.pick);
  return (
    <>
      <Fund pick={chosen.pick} kind={kind} />
      {chosen.belowMin ? (
        <p className="pl-heed">{mode === 'monthly'
          ? 'This part is below the fund’s minimum first investment. Many funds take SIPs from ₹100 to ₹500 a month, so check its SIP minimum.'
          : 'This part is below every listed fund’s minimum. It can wait and be added with your next amount.'}</p>
      ) : null}
      {others.length ? <Disclosure summary={`Compare with ${others.length === 1 ? 'another that passes' : `${others.length} others that pass`}`}>{others.map(p => <Fund key={p.fund.code} pick={p} kind={kind} />)}{line}</Disclosure> : null}
    </>
  );
}

function Fund({ pick: p, kind }: { pick: Pick; kind: string }) {
  return (
    <div className="pl-fund">
      <ul><FundRow fund={p.fund} /></ul>
      <p>Passes because: {plain(p.reason)}.{p.fund.min_investment == null ? '' : ` Minimum first investment ${rupees(p.fund.min_investment)}.`}</p>
      <Disclosure summary="What would remove it"><p>{dropOut(p, FUND_QUERIES[kind])}</p></Disclosure>
    </div>
  );
}
