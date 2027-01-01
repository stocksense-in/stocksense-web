'use client';
// Looking back on a practice buy: how it was decided, then how it turned out, then the two side by side. The rules and
// the wording are in lib/lookBack.ts; the days, the rupees and NIFTY 50 come from spellOf() in lib/paper.ts.
import { lookBack, outcomeOf, readStood, toLookBackOn, type Look } from '@/lib/lookBack';
import { daysBetween, plannedSale, readNote, review, type Reading, type Stood } from '@/lib/notes';
import { boughtAfter, spellOf, type Close, type Portfolio, type Position, type Trade } from '@/lib/paper';
import { currentLate } from '@/lib/pricesAsOfStore';
import { LessonLink } from '../course/LessonLink';
import { Mark } from './Notes';

/** NIFTY 50's daily closes: undefined while they load, null when they didn't. */
export type Nifty = Close[] | null | undefined;

/** How each reason stands by today's figures; null without them. */
export const stoodBy = (x: Pick<Position, 'note'>, today: Reading | null | undefined): Stood | null => {
  const n = readNote(x.note);
  return n && today ? Object.fromEntries(review(n, today, null).lines.map(l => [l.id, l.state])) : null;
};

/** Old prices on the site can be from before a purchase, and then say nothing about it. */
const tooOld = (p: Portfolio, symbol: string, day: string) => !!currentLate() && boughtAfter(p, symbol, day);

/** Something still held. Null while it is too soon, or a price is missing. */
export function lookAtHolding(p: Portfolio, x: Position, price: number | null | undefined, day: string | null, nifty: Nifty, today: Reading | null | undefined): Look | null {
  if (price == null || !day || nifty === undefined || tooOld(p, x.symbol, day)) return null;
  const spell = spellOf(p, x.symbol, { price, day }, nifty), note = readNote(x.note);
  return spell && lookBack({ note, lateDays: note ? daysBetween(spell.openedAt, note.at) : 0, spell, startCash: p.startCash, stood: stoodBy(x, today) });
}

/** The price since buying, beside the market: for the sell sheet, however soon it is. */
export function sinceBuying(p: Portfolio, x: Position, price: number | null, day: string | null, nifty: Nifty): string[] {
  const spell = price === null || !day || nifty === undefined || tooOld(p, x.symbol, day) ? null : spellOf(p, x.symbol, { price, day }, nifty);
  return spell ? outcomeOf(spell).lines : [];
}

/** A sale from the log. Null for an ETF's. */
export function lookAtSale(p: Portfolio, t: Trade, nifty: Nifty): Look | null {
  if (nifty === undefined || !toLookBackOn([t]).length) return null;
  const spell = spellOf(p, t.symbol, { sale: t.id }, nifty), note = readNote(t.note), why = t.why ?? null;
  return spell && lookBack({
    note, lateDays: note ? daysBetween(spell.openedAt, note.at) : 0, spell, startCash: p.startCash, stood: null,
    sale: { why, planned: plannedSale(why, note), safety: t.reason === 'stop', stood: readStood(t.stood) },
  });
}

export function LookBack({ look }: { look: Look }) {
  return (
    <section className="nt nt-look nx-stack" aria-label="Looking back">
      <div>
        <h3>How you decided</h3>
        <ul className="nt-lines">
          {look.decision.map(d => <li key={d.text}><Mark icon={d.ok ? 'check' : d.ok === null ? 'minus' : 'alert'} tone={d.ok ? 'ok' : d.ok === null ? 'none' : 'look'} /><p>{d.text}</p></li>)}
          {look.sale ? <li><Mark icon="info" tone="none" /><p>{look.sale}</p></li> : null}
        </ul>
      </div>
      <div>
        <h3>How it turned out</h3>
        <p>{look.outcome.join(' ')}</p>
      </div>
      <div className="nt-together">
        <h3>A good decision isn’t the same as a good result</h3>
        <p>{look.together}</p>
        {look.lesson ? <LessonLink id={look.lesson.id} ask={look.lesson.ask} /> : null}
      </div>
    </section>
  );
}
