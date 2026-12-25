'use client';
// "Why I bought it": writing the note, reading it beside today, and seeing it again when selling. Shared by Practice
// and What I own. The rules and the wording of every comparison are in lib/notes.ts.
import { Link } from '../../ui/Link';
import { useId, useState, type ReactNode } from 'react';
import { companyHref, type CompanyTab } from '@/lib/company';
import { lessonHref } from '@/lib/addresses';
import { LESSON_NAMES } from '@/lib/lessonNames';
import { fmtDate } from '@/lib/dates';
import { pageHref } from '@/lib/nav';
import {
  addSellIf, due, DUE_TEXT, EMPTY_NOTE, honestLine, lookedAgain, makeNote, MAX_WORDS, notSo, offered, reasonWords, review, saleOptions, SELL_IF, writtenWhen,
  type BuyNote, type LineState, type NoteDraft, type Reading, type ReasonId, type SaleWhy, type SellId,
} from '@/lib/notes';
import type { MetricKey } from '@/lib/types';
import { useLate } from '@/lib/pricesAsOfStore';
import { Chip } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { TextArea } from '../../ui/Field';
import { Icon, type IconName } from '../../ui/Icon';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import './notes.css';

/** undefined while loading, null when it didn't load. */
type Maybe = Reading | null | undefined;

const toggle = <T extends string>(xs: T[], x: T): T[] => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x]);
const SEE: Record<string, { tab: CompanyTab; learn?: MetricKey }> = {
  debt: { tab: 'financials', learn: 'de' }, growth: { tab: 'financials', learn: 'cagr' }, roe: { tab: 'financials', learn: 'roe' },
  price: { tab: 'checklist', learn: 'pe' }, dividend: { tab: 'dividends' }, owners: { tab: 'holders', learn: 'promoter' },
};

export function NoteEditor({ draft, onChange, reading, onRetry, asked = true }: {
  draft: NoteDraft; onChange: (d: NoteDraft) => void; reading: Maybe; onRetry: () => void; /** Shows the question; false where the heading already asks it. */ asked?: boolean;
}) {
  const late = useLate();
  const id = useId();
  const { tips } = LESSON_NAMES;
  const chosen = offered(reading ?? null).filter(r => draft.reasons.includes(r.id));
  const started = draft.reasons.length > 0;
  return (
    <div className="nt nx-stack">
      <div role="group" aria-labelledby={asked ? `${id}-q` : undefined} aria-label={asked ? undefined : 'Your reasons'}>
        {asked ? <p className="nx-label" id={`${id}-q`}>Why are you buying it?<span className="nt-opt">Optional</span></p> : null}
        <p className="nx-hint">Choose any that are true for you. We save {late ? 'the figures shown here' : 'today’s figures'} beside them, so you can check later.</p>
        <div className="nt-chips">
          {offered(reading ?? null).map(r => <Chip key={r.id} pressed={draft.reasons.includes(r.id)} onClick={() => onChange({ ...draft, reasons: toggle<ReasonId>(draft.reasons, r.id) })}>{r.label}</Chip>)}
        </div>
        {reading === undefined ? <Loading what="reasons to choose from"><Skeleton w="80%" h={36} /></Loading> : null}
        {reading === null ? <p className="nx-hint">Its figures didn’t load, so there are fewer reasons to choose from. <button type="button" className="nx-text-link" onClick={onRetry}>Try again</button></p> : null}
      </div>
      <ul className="nt-lines" aria-live="polite">
        {chosen.map(r => {
          const honest = r.id === 'tip' || r.id === 'rising', a = r.id === 'tip' || r.id === 'rising' ? undefined : reading?.answers[r.id];
          const so = a?.stand === 'yes';
          return (
            <li key={r.id}>
              <Mark icon={so ? 'check' : honest ? 'info' : 'alert'} tone={so ? 'ok' : honest ? 'none' : 'look'} />
              <p>{r.id === 'tip' || r.id === 'rising' ? <>{honestLine(r.id, reading ?? null)}{tips ? <> <Link href={lessonHref('tips')} target="_blank" className="nx-text-link">{tips.title}<span className="nx-sr"> (opens in a new tab)</span></Link>, a {tips.minutes}-minute lesson.</> : null}</> : a?.text}</p>
            </li>
          );
        })}
      </ul>
      {started ? <SellIf id={id} draft={draft} onChange={onChange} /> : null}
      <Disclosure summary={started ? 'In your own words' : 'In your own words, and what would make you sell'}>
        <div className="nx-stack">
          <TextArea label="Why you’re buying it" value={draft.words} maxLength={MAX_WORDS} onChange={e => onChange({ ...draft, words: e.target.value })} />
          {started ? null : <SellIf id={id} draft={draft} onChange={onChange} />}
          <TextArea label="Anything else that would make you sell" value={draft.sellWords} maxLength={MAX_WORDS} onChange={e => onChange({ ...draft, sellWords: e.target.value })} />
        </div>
      </Disclosure>
    </div>
  );
}

/** Asked in the open once a reason is chosen: with nothing chosen yet, there is nothing to change one's mind about. */
function SellIf({ id, draft, onChange }: { id: string; draft: NoteDraft; onChange: (d: NoteDraft) => void }) {
  return (
    <div role="group" aria-labelledby={`${id}-s`}>
      <p className="nx-label" id={`${id}-s`}>What would make you sell?<span className="nt-opt">Optional</span></p>
      <p className="nx-hint">Easier to decide now than on a bad day.</p>
      <div className="nt-chips">{SELL_IF.map(x => <Chip key={x.id} pressed={draft.sellIf.includes(x.id)} onClick={() => onChange({ ...draft, sellIf: toggle<SellId>(draft.sellIf, x.id) })}>{x.label}</Chip>)}</div>
    </div>
  );
}

export function Mark({ icon, tone }: { icon: IconName; tone: 'ok' | 'look' | 'none' }) {
  return <span className="nt-mark" data-tone={tone}><Icon name={icon} size={18} /></span>;
}

/** On the review step: the reasons as given, and once more any the figures don't bear out. */
export function NoteRecap({ draft, reading }: { draft: NoteDraft; reading: Maybe }) {
  const odd = notSo(draft, reading ?? null);
  if (!draft.reasons.length) return null;
  return (
    <div className="nt nx-stack">
      <p className="nx-prose">Your {draft.reasons.length === 1 ? 'reason' : 'reasons'}: {reasonWords(draft.reasons)}.</p>
      {odd.length ? <ul className="nt-lines">{odd.map(a => <li key={a.text}><Mark icon="alert" tone="look" /><p>{a.text}</p></li>)}</ul> : null}
    </div>
  );
}

const STATE: Record<LineState, { word: string; icon: IconName; tone: 'ok' | 'look' | 'none' }> = {
  holds: { word: 'Still holds', icon: 'check', tone: 'ok' }, changed: { word: 'Changed', icon: 'alert', tone: 'look' },
  never: { word: 'Wasn’t so then either', icon: 'alert', tone: 'look' }, unknown: { word: 'Can’t be checked', icon: 'minus', tone: 'none' },
};

/** What was written, and what has happened to each reason since. */
export function NoteReview({ symbol, note, reading, gainPct, onRetry, links = true }: {
  symbol: string; note: BuyNote; reading: Maybe; gainPct: number | null; onRetry: () => void; links?: boolean;
}) {
  const late = useLate();
  const r = review(note, reading ?? null, gainPct);
  const sells = [...SELL_IF.filter(x => note.sellIf.includes(x.id)).map(x => (x.id === 'gone' ? 'A reason stops being true' : x.label)), ...(note.sellWords ? [`“${note.sellWords}”`] : [])];
  return (
    <div className="nt nx-stack">
      {note.words ? <blockquote className="nt-words">{note.words}</blockquote> : null}
      {!note.reasons.length ? null : reading === undefined ? <Loading what="what has changed"><Skeleton h={20} /><Skeleton w="80%" h={20} /></Loading>
        : reading === null ? <ErrorState title={late ? 'The figures didn’t load' : 'Today’s figures didn’t load'} onRetry={onRetry}>You wrote: {reasonWords(note.reasons)}. Your note is safe.</ErrorState> : (
          <>
            {r.price ? <p className="nt-price">{r.price}</p> : null}
            <ul className="nt-lines">
              {r.lines.map(l => (
                <li key={l.id}>
                  <Mark icon={STATE[l.state].icon} tone={STATE[l.state].tone} />
                  <div>
                    <strong>{STATE[l.state].word}</strong>
                    <p>{l.text}</p>
                    {links && (l.state === 'changed' || l.state === 'never') && SEE[l.id] ? (
                      <p className="nt-links"><Link className="nx-text-link" href={companyHref(symbol, SEE[l.id].tab)}>See its figures</Link>{SEE[l.id].learn ? <Link className="nx-text-link" href={`${pageHref('learn')}#${SEE[l.id].learn}`}>What this measures</Link> : null}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {r.news.length ? <p className="nx-note">{r.news.join(' ')}</p> : null}
          </>
        )}
      {sells.length ? <div><p className="nx-label">What you said would make you sell</p><ul className="nt-sells">{sells.map(x => <li key={x}>{x}</li>)}</ul></div> : null}
    </div>
  );
}

/** A holding's note, whole: read it, mark it as read again, or write one. */
export function HoldingNote({ symbol, note, reading, gainPct, boughtOn, onRetry, onSave, look }: {
  symbol: string; note: BuyNote | null; reading: Maybe; gainPct: number | null; /** ISO day, when it is known. */ boughtOn: string | null; onRetry: () => void; onSave: (n: BuyNote | null, said: string) => void;
  /** How it was decided and how it turned out, where the page can work that out. */ look?: ReactNode;
}) {
  const late = useLate();
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [removing, setRemoving] = useState(false);
  const [ends, setEnds] = useState<NoteDraft | null>(null); // what would make them sell, being added
  const id = useId();
  if (!note || draft) {
    const d = draft ?? EMPTY_NOTE;
    const ready = reading === undefined ? null : makeNote(d, reading?.facts ?? null, new Date()); // its figures are part of it, so it waits for them
    return (
      <div className="nx-stack">
        <p className="nx-prose">{note ? `A new note takes the place of the old one, with ${late ? 'the figures shown here' : 'today’s figures'} beside it.` : `It isn’t too late to write it down. The figures saved with it are ${late ? 'the ones shown here' : 'today’s'}, not those from the day you bought.`}</p>
        <NoteEditor draft={d} onChange={setDraft} reading={reading} onRetry={onRetry} asked={false} />
        <div className="nx-row nx-wrap">
          <Button variant="primary" disabled={!ready} onClick={() => { onSave(ready, 'Note saved in this browser'); setDraft(null); }}>Save note</Button>
          {note ? <Button onClick={() => setDraft(null)}>Keep the old one</Button> : null}
        </div>
        {note ? null : look}
      </div>
    );
  }
  const why = reading ? due(note, reading.facts.quarter, new Date()) : null; // without today's figures there is nothing to read it beside
  return (
    <div className="nx-stack">
      <p className="nx-note">Written on {fmtDate(note.at.slice(0, 10))}{boughtOn ? `, ${writtenWhen(note, boughtOn)}` : ''}.</p>
      {/* With a look back below, the price is said there, beside the market. */}
      <NoteReview symbol={symbol} note={note} reading={reading} gainPct={look ? null : gainPct} onRetry={onRetry} />
      {note.sellIf.length || note.sellWords ? null : ends ? (
        <div className="nx-stack">
          <SellIf id={id} draft={ends} onChange={setEnds} />
          <TextArea label="Anything else that would make you sell" value={ends.sellWords} maxLength={MAX_WORDS} onChange={e => setEnds({ ...ends, sellWords: e.target.value })} />
          <div className="nx-row nx-wrap"><Button variant="primary" size="sm" disabled={!addSellIf(note, ends, new Date())} onClick={() => { onSave(addSellIf(note, ends, new Date()), 'Added to your note'); setEnds(null); }}>Add to my note</Button><Button size="sm" onClick={() => setEnds(null)}>Not now</Button></div>
        </div>
      ) : <div><Button size="sm" onClick={() => setEnds(EMPTY_NOTE)}>Add what would make me sell</Button></div>}
      {look}
      {why ? (
        <div className="nt-due" role="status">
          <p>{DUE_TEXT[why]}</p>
          <Button size="sm" onClick={() => onSave(lookedAgain(note, reading?.facts.quarter ?? null, new Date()), 'We’ll ask again after new results, or in about three months')}>I’ve read it</Button>
        </div>
      ) : null}
      {removing ? (
        <div className="nx-row nx-wrap" role="group" aria-label="Delete this note?"><span>Delete this note? It can’t be undone.</span><Button size="sm" onClick={() => onSave(null, 'Note deleted')}>Delete</Button><Button size="sm" autoFocus onClick={() => setRemoving(false)}>Keep</Button></div>
      ) : (
        <div className="nx-row nx-wrap nt-edit"><Button size="sm" variant="quiet" onClick={() => setDraft(EMPTY_NOTE)}>Write a new one</Button><Button size="sm" variant="quiet" onClick={() => setRemoving(true)}>Delete</Button></div>
      )}
    </div>
  );
}

/** In the sell sheet: the note, the price since, and in one tap what led to the sale. */
export function SellNote({ symbol, note, reading, outcome, why, onWhy, onRetry }: {
  symbol: string; note: BuyNote | null; reading: Maybe; /** The price beside the market since buying. */ outcome: string[]; why: SaleWhy | null; onWhy: (w: SaleWhy | null) => void; onRetry: () => void;
}) {
  const id = useId();
  return (
    <section className="nt-sell nx-stack" aria-label="Before you sell">
      {note ? <><h3>Why you bought it</h3><NoteReview symbol={symbol} note={note} reading={reading} gainPct={null} onRetry={onRetry} links={false} /></> : null}
      {outcome.length ? <><h3>The price since then</h3><p className="nt-out">{outcome.join(' ')}</p></> : null}
      <div role="group" aria-labelledby={id}>
        <p className="nx-label" id={id}>What made you sell?<span className="nt-opt">Optional</span></p>
        <div className="nt-chips">{saleOptions(note).map(o => <Chip key={o.id} pressed={why === o.id} onClick={() => onWhy(why === o.id ? null : o.id)}>{o.label}{o.written && o.id !== 'words' ? <span className="nx-sr">, as you wrote</span> : null}</Chip>)}</div>
      </div>
    </section>
  );
}
