'use client';
// What the page opens about one holding or one sale: the note, how it was decided and how it turned out.
import { fmtRupees, type StockOut } from '@/lib/api';
import { readNote, reasonWords, type BuyNote, type Reading } from '@/lib/notes';
import { dayOf, type Portfolio, type Position, type Trade } from '@/lib/paper';
import { Loading, Skeleton } from '../../ui/State';
import { LookBack, lookAtHolding, lookAtSale, type Nifty } from '../notes/LookBack';
import { HoldingNote } from '../notes/Notes';
import { day, Gain, shares } from './money';

export function HeldNote({ p, x, quote, nifty, reading, gainPct, onRetry, onSave }: {
  p: Portfolio; x: Position; quote: StockOut | null | undefined; nifty: Nifty; reading: Reading | null | undefined; gainPct: number | null;
  onRetry: () => void; onSave: (n: BuyNote | null, said: string) => void;
}) {
  const look = lookAtHolding(p, x, quote?.price, dayOf(quote?.price_at ?? quote?.updated_at), nifty, reading);
  return <HoldingNote symbol={x.symbol} note={readNote(x.note)} reading={reading} gainPct={gainPct} boughtOn={x.openedAt} onRetry={onRetry} onSave={onSave} look={look ? <LookBack look={look} /> : undefined} />;
}

export function SaleReview({ p, t, nifty }: { p: Portfolio; t: Trade; nifty: Nifty }) {
  const note = readNote(t.note), look = lookAtSale(p, t, nifty);
  return (
    <div className="nx-stack">
      <p className="nx-prose">You sold {shares(t.qty)} on {day(t.at)} at {fmtRupees(t.price)}{t.pnl === null ? '.' : <>: <Gain value={t.pnl} /> after charges.</>}</p>
      {note?.reasons.length ? <p className="nx-prose">Your {note.reasons.length === 1 ? 'reason' : 'reasons'} for buying: {reasonWords(note.reasons)}.</p> : null}
      {note?.words ? <blockquote className="nt-words">{note.words}</blockquote> : null}
      {look ? <LookBack look={look} /> : nifty === undefined ? <Loading what="the days in between"><Skeleton h={20} /><Skeleton w="80%" h={20} /></Loading>
        : <p className="nx-note">Your trades no longer go back to when you bought these shares, so the two can’t be compared.</p>}
    </div>
  );
}
