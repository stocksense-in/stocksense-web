'use client';
// What opens from the check-up: one finding, every check, and one holding with its own checks.
import { Link } from '../../ui/Link';
import { fundHref } from '@/lib/addresses';
import { useState } from 'react';
import { fmtCrore, fmtRupees } from '@/lib/api';
import type { Check } from '@/lib/checklist';
import { type Finding, fundSplit, type Holding, type Row, type StockHolding } from '@/lib/checkup';
import { companyHref } from '@/lib/company';
import { fmtDate } from '@/lib/mf';
import { readNote, type BuyNote, type Reading } from '@/lib/notes';
import { dated, onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import type { PlanKind } from '@/lib/regular';
import { carefulPe, fits, LENDERS, type Profile, reasons, RULES } from '@/lib/profile';
import { sellHref } from '@/lib/sellHref';
import { Badge } from '../../ui/Badge';
import { Button, ButtonLink } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Meter } from '../../ui/Meter';
import { Facts } from '../../ui/Stat';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { LessonLink } from '../course/LessonLink';
import { HoldingNote } from '../notes/Notes';
import { ruleWords } from '../funds/shared';
import { CommissionCost } from '../regular/Regular';
import { EtfPart, Resplit } from './EtfPart';
import { Gain, isVirtual, LevelMark, rupees, share, Virtual } from './shared';
import type { Checks } from './useChecks';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function FindingBody({ f, rows, onHolding }: { f: Finding; rows: Row[]; onHolding: (id: number) => void }) {
  const about = (f.holdings ?? []).flatMap(id => rows.find(r => r.id === id) ?? []);
  return (
    <div className="nx-stack cu-sheet">
      <p>{f.level === 'ok' ? <Badge icon="check">Within range</Badge> : <Badge tone="alert" icon="alert">{f.level === 'high' ? 'Look at this first' : 'Worth a look'}</Badge>}</p>
      <p>{f.reason}</p>
      {f.scale ? <Meter label={f.scale.label ?? f.title} value={f.scale.value} min={0} max={f.scale.max} low={f.scale.low} high={f.scale.high} format={pct} band="Comfortable" /> : null}
      {f.points?.length ? <ul className="cu-points">{f.points.map(p => <li key={p}>{p}</li>)}</ul> : null}
      <section><h3>Why it matters</h3><p>{f.range}</p></section>
      <section><h3>What people usually do</h3><p>{f.usually}</p></section>
      {f.costs ? <section><h3>What a change would cost</h3><p>{f.costs}</p></section> : null}
      {about.length ? (
        <section>
          <h3>{f.id === 'stocks' ? 'Which ones' : 'What it is about'}</h3>
          <ul className="nx-list cu-about">{about.map(r => (
            <li key={r.id}><button type="button" onClick={() => onHolding(r.id)}><span>{r.label}</span><span className="nx-num">{r.value == null ? '' : `${rupees(r.value)}, ${share(r.weight)}`}</span><Icon name="chevron-right" size={18} /></button></li>
          ))}</ul>
        </section>
      ) : null}
      {f.holding != null ? <Button onClick={() => onHolding(f.holding!)}>See this holding</Button>
        : f.id === 'mix' ? <ButtonLink href="/invest">Plan where new money goes</ButtonLink> : null}
    </div>
  );
}

export function AllBody({ checks, onOpen }: { checks: Finding[]; onOpen: (id: string) => void }) {
  return <ul className="nx-list cu-findings">{checks.map(f => <FindingRow key={f.id} f={f} onOpen={onOpen} />)}</ul>;
}

/** `lead`: the most important one also says what people do about it, without opening it. */
export function FindingRow({ f, onOpen, lead }: { f: Finding; onOpen: (id: string) => void; lead?: boolean }) {
  return (
    <li>
      <button type="button" className="cu-finding" onClick={() => onOpen(f.id)}>
        <LevelMark level={f.level} />
        <span><strong>{f.title}</strong><small>{f.reason}</small>{lead ? <small className="cu-lead">{f.usually}</small> : null}</span>
        <Icon name="chevron-right" size={18} />
      </button>
    </li>
  );
}

export function HoldingBody({ h, r, c, profile, onRemove, retry, reading, onReadAgain, onNote, onPlan }: {
  h: Holding; r: Row; c: Checks; profile: Profile | null; onRemove: () => void; retry: () => void;
  /** For the note on why it was bought. */ reading: Reading | null | undefined; onReadAgain: () => void; onNote: (n: BuyNote | null, said: string) => void;
  /** Puts right which plan of its fund this is; missing when the other plan is in the list too. */ onPlan?: (plan: PlanKind) => void;
}) {
  const late = useLate();
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div className="nx-stack cu-sheet" role="group" aria-label={`Remove ${r.label}`}>
        <p><strong>Remove {r.label} from this list?</strong></p>
        <p>This changes only what’s saved here, not your real {h.kind === 'stock' ? 'shares' : h.kind === 'etf' ? 'units' : 'fund'}.</p>
        <div className="nx-row"><Button variant="primary" onClick={onRemove}>Remove</Button><Button autoFocus onClick={() => setAsking(false)}>Keep</Button></div>
      </div>
    );
  }
  const quote = h.kind === 'stock' ? c.quotes[h.symbol] : null;
  const fund = h.kind === 'fund' ? c.funds[h.code] : null, regular = h.kind === 'fund' && h.plan === 'regular';
  const nav = regular ? fund?.regular : fund;
  const etf = h.kind === 'etf' ? c.etfs[h.symbol] : null;
  return (
    <div className="nx-stack cu-sheet">
      {isVirtual(h) ? <p><Virtual /> Brought in from Practice.</p> : null}
      <Facts items={[
        ...(h.kind === 'stock'
          ? [{ label: 'Shares', value: h.qty.toLocaleString('en-IN') }, { label: 'Average price paid', value: fmtRupees(h.avg) }, { label: h.kind === 'stock' && late ? `Price${onDay(late)}` : 'Price now', value: quote?.price != null ? fmtRupees(quote.price) : 'No price yet' }]
          : h.kind === 'etf'
          ? [{ label: 'Units', value: h.qty.toLocaleString('en-IN') }, { label: 'Average price paid', value: fmtRupees(h.avg) }, { label: etf ? `Price at the close, ${fmtDate(etf.price_date)}` : 'Price', value: etf ? fmtRupees(etf.price) : 'No price yet' }]
          : h.units != null
            ? [{ label: 'Units', value: h.units.toLocaleString('en-IN') }, { label: `Value of one unit${nav ? `, ${fmtDate(nav.nav_date)}` : ''}`, value: nav ? fmtRupees(nav.nav) : 'No value yet' }]
            : []),
        ...(h.kind === 'fund' ? [{ label: 'Plan', value: regular ? 'Regular, sold with a commission' : 'Direct' }] : []),
        { label: 'Put in', value: rupees(r.invested) },
        { label: h.kind === 'fund' && !r.fromNav ? 'Worth, as you entered it' : h.kind === 'stock' ? dated(late, 'Worth now', d => `Worth on ${d}`, 'Worth') : h.kind === 'etf' ? 'Worth at that price' : 'Worth now', value: r.value == null ? '–' : rupees(r.value) },
        { label: 'Gain in total', value: <Gain value={r.gain} pct={r.gainPct} /> },
        { label: 'Share of everything', value: share(r.weight) },
      ]} />
      {h.kind === 'stock' && r.gainPct != null && r.gainPct <= DOWN ? <Down pct={r.gainPct} /> : null}
      {h.kind === 'stock' ? <NoteSection h={h} r={r} reading={reading} onReadAgain={onReadAgain} onNote={onNote} /> : null}
      {h.kind === 'etf' && etf ? <Resplit e={etf} gainPct={r.gainPct} /> : null}
      {h.kind === 'etf' ? <EtfPart symbol={h.symbol} e={etf} value={r.value} closed={c.etfResults.find(x => x.id === h.id)?.closed} retry={retry} /> : h.kind === 'stock' ? <StockChecks symbol={h.symbol} c={c} profile={profile} retry={retry} /> : <>
        {regular && fund ? <CommissionCost fund={fund} value={r.value} gain={r.gain} /> : null}
        <FundChecks code={h.code} c={c} retry={retry} regular={regular} />
        {onPlan && (regular || fund?.regular) ? (
          <section>
            <h3>{regular ? 'Is it the direct plan after all?' : 'Is yours the regular plan?'}</h3>
            <p>{regular ? 'If its name in your statement says Direct, change it here.' : 'If its name in your statement says Regular, or doesn’t say Direct, change it here. We’ll use that plan’s own value and show what its commission costs.'}</p>
            <Button size="sm" className="cu-write" onClick={() => onPlan(regular ? 'direct' : 'regular')}>{regular ? 'It’s the direct plan' : 'It’s the regular plan'}</Button>
          </section>
        ) : null}
      </>}
      {isVirtual(h) ? null : <section><h3>Thinking of selling it?</h3><p>Go through why, how much, what reaches your bank after tax, and the order itself.</p><ButtonLink size="sm" className="cu-write" href={sellHref({ held: h.id })}>Before you sell</ButtonLink></section>}
      <div><Button size="sm" variant="quiet" icon="close" onClick={() => setAsking(true)}>Remove from this list</Button></div>
    </div>
  );
}

const DOWN = -10; // %: from here a fall is worth a word

/** For a share that is worth less than was paid. It answers what people ask then, and leaves the choice to them. */
function Down({ pct }: { pct: number }) {
  return (
    <section>
      <h3>It’s down {Math.round(-pct)}% from what you paid</h3>
      <p>What you paid doesn’t change what it is worth now, or what it does next. Ask instead: knowing what you know today, would you still want to own it? Your reasons for buying and the checks below help with that.</p>
      <p>Buying more only because it’s cheaper puts more of your money in one company. If it keeps falling, you lose on all of it.</p>
      <LessonLink id="selling" ask="Thinking of selling?" />
    </section>
  );
}

/** Real holdings don't record the day they were bought, so the note says only when it was written. */
function NoteSection({ h, r, reading, onReadAgain, onNote }: { h: StockHolding; r: Row; reading: Reading | null | undefined; onReadAgain: () => void; onNote: (n: BuyNote | null, said: string) => void }) {
  const note = readNote(h.note);
  const [writing, setWriting] = useState(false);
  // The average price typed in doesn't follow a split or bonus, so after one the gain would be wrong.
  const gainPct = note && reading?.resets.some(d => d > note.at.slice(0, 10)) ? null : r.gainPct;
  return (
    <section>
      <h3>Why I bought it</h3>
      {note || writing ? <HoldingNote symbol={h.symbol} note={note} reading={reading} gainPct={gainPct} boughtOn={null} onRetry={onReadAgain} onSave={(n, said) => { setWriting(false); onNote(n, said); }} />
        : <><p>A few words now let you check later whether your reasons still hold.</p><Button size="sm" className="cu-write" onClick={() => setWriting(true)}>Write it down</Button></>}
    </section>
  );
}

const ORDER: Record<Check['status'], number> = { fail: 0, watch: 1, na: 2, pass: 3 };
const WORD: Record<Check['status'], string> = { fail: 'Missed', watch: 'Worth a look', na: 'Not known', pass: 'Passes' };

function StockChecks({ symbol, c, profile, retry }: { symbol: string; c: Checks; profile: Profile | null; retry: () => void }) {
  const list = c.stockChecks[symbol], quote = c.quotes[symbol];
  const r = profile ? RULES[profile.risk] : null;
  const good = quote ? reasons(quote) : [];
  return (
    <>
      <section>
        <h3>The seven checks</h3>
        {list === undefined ? <SkeletonRows rows={4} what="the checks" />
          : list === null ? <ErrorState title="Checks not available" onRetry={retry}>This company’s data didn’t load.</ErrorState>
          : (
            <ul className="cu-checks">
              {[...list].sort((a, b) => ORDER[a.status] - ORDER[b.status]).map(x => (
                <li key={x.id}>
                  <span className="cu-mark" data-level={x.status === 'pass' ? 'ok' : x.status === 'na' ? 'none' : 'watch'}><Icon name={x.status === 'pass' ? 'check' : x.status === 'na' ? 'minus' : 'alert'} size={18} /></span>
                  <div><strong>{x.question}</strong> <span className="cu-word">{WORD[x.status]}</span>{x.status === 'pass' ? null : <p>{x.reason}</p>}</div>
                </li>
              ))}
            </ul>
          )}
      </section>
      {profile && r && quote ? (
        <section>
          <h3>{fits(quote, profile) ? 'Fits your profile' : 'Outside your profile’s limits'}</h3>
          <p>
            {r.label}: score {quote.score ?? 'not known'} (needs {r.minScore} or more), size {fmtCrore(quote.market_cap)} (needs {fmtCrore(r.minCap)} or more)
            {r.maxDe != null && !(quote.sector && LENDERS.has(quote.sector)) ? `, debt to equity ${quote.de?.toFixed(2) ?? 'not known'} (needs ${r.maxDe} or less)` : ''}{r.maxPe != null && carefulPe(quote) ? `, price ${Math.round(carefulPe(quote)!)} times a year’s profit (needs ${r.maxPe} or less)` : ''}{profile.sectors.length ? ', in your chosen sectors' : ''}.
          </p>
        </section>
      ) : null}
      {good.length ? <section><h3>Its strengths</h3><p>{good.join('; ')}.</p></section> : null}
      <ButtonLink href={companyHref(symbol, 'checklist')}>Open its page</ButtonLink>
    </>
  );
}

function FundChecks({ code, c, retry, regular }: { code: number; c: Checks; retry: () => void; regular: boolean }) {
  const f = c.funds[code], k = c.fundChecks[code];
  if (f === null) return <ErrorState title="Checks not available" onRetry={retry}>This fund’s record didn’t load, or the fund has closed.</ErrorState>;
  if (!f || !k) return <SkeletonRows rows={2} what="the checks" />;
  const note = fundSplit(f).note;
  return (
    <>
      <section>
        <h3>The goal planner’s rule</h3>
        {!k.kind ? <p>{f.category === 'Sectoral/Thematic'
          ? 'A sector or theme fund bets on one part of the economy, so comparing it with funds that bet on other parts says little. What matters more is how large a slice it is.'
          : 'There is no like-for-like rule for this kind of fund. Its factsheet shows what it holds.'}</p>
          : !k.verdict ? <ErrorState title="Checks not available" onRetry={retry}>The other funds of its kind didn’t load.</ErrorState>
          : <><p>{k.verdict.why}</p><p className="nx-note">{ruleWords(k.kind.query, k.byCost)}{regular ? ' These are the direct plan’s figures. The regular plan holds the same things and earns less, by the commission.' : ''}</p></>}
      </section>
      <section><h3>How it counts in your mix</h3><p>{f.category}.{note ? ` ${note}` : ''}</p></section>
      <p className="nx-alone"><Link href={fundHref({ code, name: f.name })} className="nx-text-link">Open its page</Link></p>
    </>
  );
}
